import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/tracking.dart';
import '../theme.dart';
import '../util/format.dart';
import '../widgets/app_states.dart';

String _two(int n) => n.toString().padLeft(2, '0');

String _dateTime(DateTime d) => '${_two(d.day)}/${_two(d.month)} ${_two(d.hour)}:${_two(d.minute)}';

/// `YYYY-MM-DD` → `DD/MM/YYYY`. Anything else is returned unchanged.
String _day(String iso) {
  final p = iso.split('-');
  return p.length == 3 ? '${p[2]}/${p[1]}/${p[0]}' : iso;
}

/// Order tracking for a shopper: status timeline, items, totals and the shop's contact.
/// Opened from the order-done screen with the private token.
class TrackScreen extends StatefulWidget {
  const TrackScreen({super.key, required this.token});

  final String token;

  @override
  State<TrackScreen> createState() => _TrackScreenState();
}

class _TrackScreenState extends State<TrackScreen> {
  Future<TrackedOrder>? _future;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= _load();
  }

  Future<TrackedOrder> _load() => context.read<Repository>().trackOrder(widget.token);

  Future<void> _refresh() async {
    final next = _load();
    setState(() => _future = next);
    try {
      await next;
    } catch (_) {
      // the error is shown by the FutureBuilder; the refresh indicator just closes
    }
  }

  Future<void> _cancel() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('إلغاء الطلب'),
        content: const Text('متأكد إنك عايز تلغي الطلب ده؟'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('لا')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('أيوه، ألغيه')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    final repo = context.read<Repository>();
    final messenger = ScaffoldMessenger.of(context);
    try {
      final updated = await repo.cancelOrder(widget.token);
      if (!mounted) return;
      setState(() => _future = Future.value(updated));
      messenger.showSnackBar(const SnackBar(content: Text('اتلغى الطلب')));
    } catch (e) {
      if (!mounted) return;
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('تابع طلبك')),
      body: FutureBuilder<TrackedOrder>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError || !snapshot.hasData) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(errorText(snapshot.error), textAlign: TextAlign.center),
                    const SizedBox(height: 12),
                    FilledButton(onPressed: _refresh, child: const Text('حاول تاني')),
                  ],
                ),
              ),
            );
          }
          final order = snapshot.requireData;
          return RefreshIndicator(
            onRefresh: _refresh,
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                _header(order),
                const SizedBox(height: 12),
                _card(_timeline(order)),
                if (order.events.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  _card(_events(order)),
                ],
                const SizedBox(height: 12),
                _card(_items(order)),
                const SizedBox(height: 12),
                _card(_totals(order)),
                const SizedBox(height: 12),
                _card(_store(order)),
                if (order.canCancel) ...[
                  const SizedBox(height: 16),
                  OutlinedButton(
                    onPressed: _cancel,
                    style: OutlinedButton.styleFrom(foregroundColor: kSale),
                    child: const Text('ألغي الطلب'),
                  ),
                ],
              ],
            ),
          );
        },
      ),
    );
  }

  Widget _card(Widget child) => Container(
        width: double.infinity,
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16)),
        child: child,
      );

  Widget _header(TrackedOrder o) {
    final label = trackStatusLabels[o.status] ?? o.status;
    return _card(
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: SelectableText(
                  o.number,
                  style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800, letterSpacing: 1),
                ),
              ),
              Chip(label: Text(label)),
            ],
          ),
          if (o.firstName.isNotEmpty || o.city.isNotEmpty)
            Text(
              [o.firstName, o.city].where((s) => s.isNotEmpty).join(' — '),
              style: const TextStyle(color: kMuted),
            ),
          if (o.createdAt != null) Text('اتعمل: ${_dateTime(o.createdAt!)}', style: const TextStyle(color: kMuted)),
          if (o.isPickup && o.reserveUntil != null && !o.isCancelled && o.status != 'delivered')
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text('لازم تستلم قبل ${_dateTime(o.reserveUntil!)}'),
            ),
          if (!o.isPickup && o.expectedDelivery != null && !o.isCancelled && o.status != 'delivered')
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text(
                'الوصول المتوقع: ${_day(o.expectedDelivery!)}',
                style: const TextStyle(fontWeight: FontWeight.w700),
              ),
            ),
          if (o.deliveryDelayed && o.delayNote != null)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text(o.delayNote!, style: const TextStyle(color: kSale)),
            ),
        ],
      ),
    );
  }

  Widget _timeline(TrackedOrder o) {
    if (o.isCancelled) {
      return const Text(
        'الطلب اتلغى',
        style: TextStyle(color: kSale, fontWeight: FontWeight.w800, fontSize: 16),
      );
    }
    final current = o.stepIndex;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (var i = 0; i < o.steps.length; i++)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 5),
            child: Row(
              children: [
                Icon(
                  i <= current ? Icons.check_circle : Icons.radio_button_unchecked,
                  color: i <= current ? kOk : kMuted,
                  size: 20,
                ),
                const SizedBox(width: 10),
                Text(
                  trackStatusLabels[o.steps[i]] ?? o.steps[i],
                  style: TextStyle(
                    fontWeight: i == current ? FontWeight.w800 : FontWeight.w500,
                    color: i <= current ? kInk : kMuted,
                  ),
                ),
              ],
            ),
          ),
      ],
    );
  }

  Widget _events(TrackedOrder o) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text('السجل', style: TextStyle(fontWeight: FontWeight.w800)),
        const SizedBox(height: 8),
        for (final e in o.events)
          Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: Text(
              [
                trackStatusLabels[e.status] ?? e.status,
                if (e.at != null) _dateTime(e.at!),
                if (e.reasonLabel != null) e.reasonLabel!,
              ].join(' — '),
              style: const TextStyle(color: kMuted),
            ),
          ),
      ],
    );
  }

  Widget _items(TrackedOrder o) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text('القطع', style: TextStyle(fontWeight: FontWeight.w800)),
        const SizedBox(height: 8),
        for (final it in o.items)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(it.name, style: const TextStyle(fontWeight: FontWeight.w600)),
                      Text(
                        [
                          if (it.color != null) it.color!,
                          if (it.size != null) it.size!,
                          'x${it.qty}',
                          if (it.isGift) 'هدية',
                        ].join(' · '),
                        style: const TextStyle(color: kMuted, fontSize: 12),
                      ),
                    ],
                  ),
                ),
                Text(it.isGift ? 'مجاناً' : formatEgp(it.price * it.qty)),
              ],
            ),
          ),
      ],
    );
  }

  Widget _totals(TrackedOrder o) {
    Widget row(String label, String value, {bool bold = false}) => Padding(
          padding: const EdgeInsets.symmetric(vertical: 3),
          child: Row(
            children: [
              Expanded(child: Text(label, style: TextStyle(fontWeight: bold ? FontWeight.w800 : FontWeight.w400))),
              Text(value, style: TextStyle(fontWeight: bold ? FontWeight.w800 : FontWeight.w400)),
            ],
          ),
        );

    return Column(
      children: [
        row('المجموع', formatEgp(o.subtotal)),
        if (o.discount > 0) row('الخصم', '- ${formatEgp(o.discount)}'),
        if (!o.isPickup) row('الشحن', o.shipping == 0 ? 'مجاناً' : formatEgp(o.shipping)),
        const Divider(),
        row('الإجمالي', formatEgp(o.total), bold: true),
        const SizedBox(height: 4),
        Align(
          alignment: AlignmentDirectional.centerStart,
          child: Text(
            o.isPickup ? 'الدفع في المحل' : 'الدفع عند الاستلام',
            style: const TextStyle(color: kMuted),
          ),
        ),
      ],
    );
  }

  Widget _store(TrackedOrder o) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(o.storeName, style: const TextStyle(fontWeight: FontWeight.w800)),
        if (o.storeAddress.isNotEmpty) ...[
          const SizedBox(height: 4),
          Text(o.storeAddress, style: const TextStyle(color: kMuted)),
        ],
        if (o.storePhone != null) ...[
          const SizedBox(height: 4),
          SelectableText(o.storePhone!),
        ],
      ],
    );
  }
}
