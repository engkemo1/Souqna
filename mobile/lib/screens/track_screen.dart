import 'package:flutter/material.dart';
import '../widgets/app_chrome.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../data/repository.dart';
import '../models/tracking.dart';
import '../theme.dart';
import '../util/format.dart';
import '../util/journey.dart';
import '../widgets/app_states.dart';
import '../widgets/fit_ask.dart';
import '../widgets/order_item_photo.dart';
import '../widgets/order_reason.dart';
import '../widgets/return_card.dart';
import '../widgets/review_sheet.dart';
import '../widgets/swap_card.dart';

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
  bool _confirming = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= _load();
  }

  @override
  void initState() {
    super.initState();
    Journey.page('/track/${widget.token}');
  }

  Future<TrackedOrder> _load() => context.read<Repository>().trackOrder(widget.token);

  Future<void> _refresh() async {
    final next = _load();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {
      // the error is shown by the FutureBuilder; the refresh indicator just closes
    }
  }

  Future<void> _confirm() async {
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _confirming = true);
    try {
      final updated = await context.read<Repository>().confirmOrder(widget.token);
      if (mounted) setState(() { _future = Future.value(updated); });
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _confirming = false);
    }
  }

  Widget _confirmBox(TrackedOrder o) => Container(
        width: double.infinity,
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: o.canConfirm ? Colors.white : const Color(0xFFE6F6EC),
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: o.canConfirm ? kOrange : const Color(0xFFBFE5CC), width: o.canConfirm ? 1.5 : 1),
        ),
        child: o.canConfirm
            ? Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                const Text('أكّد طلبك عشان يوصلك أسرع', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                const SizedBox(height: 4),
                const Text('ضغطة واحدة تأكد إن البيانات صح وإنك مستني الطلب.', style: TextStyle(color: kMuted, height: 1.5)),
                const SizedBox(height: 12),
                FilledButton(onPressed: _confirming ? null : _confirm, child: const Text('أكّد طلبي')),
              ])
            : const Row(children: [
                Icon(LucideIcons.check, color: kOk, size: 20),
                SizedBox(width: 8),
                Expanded(child: Text('أكّدت طلبك، شكرًا. هنبلّغك بكل خطوة.', style: TextStyle(color: kOk, fontWeight: FontWeight.w700))),
              ]),
      );

  Future<void> _cancel() async {
    // choosing a reason is the confirmation; closing the sheet keeps the order
    final reason = await pickOrderReason(context, shopperCancelReasons, title: 'هتلغي الطلب؟ قولنا ليه');
    if (reason == null || !mounted) return;
    final repo = context.read<Repository>();
    final messenger = ScaffoldMessenger.of(context);
    try {
      final updated = await repo.cancelOrder(widget.token, reason: reason);
      if (!mounted) return;
      setState(() {
        _future = Future.value(updated);
      });
      messenger.showSnackBar(const SnackBar(content: Text('اتلغى الطلب')));
    } catch (e) {
      if (!mounted) return;
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  Future<void> _review(TrackedItem item) async {
    final messenger = ScaffoldMessenger.of(context);
    final sent = await showReviewSheet(context, token: widget.token, item: item);
    if (sent == null || !mounted) return;
    if (sent['code'] != null) {
      await showDialog<void>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('شكرًا على صورتك'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('ليك خصم ${sent['value']} ج.م على طلب من ${sent['min']} ج.م، صالح ${sent['days']} يوم.', style: const TextStyle(height: 1.6)),
              const SizedBox(height: 10),
              SelectableText('${sent['code']}', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: kNavy)),
            ],
          ),
          actions: [FilledButton(onPressed: () => Navigator.pop(ctx), child: const Text('تمام'))],
        ),
      );
      if (!mounted) return;
    } else {
      messenger.showSnackBar(const SnackBar(content: Text('شكرًا! تقييمك اتنشر.')));
    }
    await _refresh();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: brandAppBar(title: const Text('تابع طلبك')),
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
                for (final s in order.swaps)
                  SwapCard(
                    key: ValueKey(s.id),
                    swap: s,
                    token: widget.token,
                    basketCount: order.basketCount,
                    onDone: (updated) {
                      if (updated == null) {
                        _refresh();
                      } else {
                        setState(() {
                          _future = Future.value(updated);
                        });
                      }
                    },
                  ),
                if (order.swaps.isEmpty && (order.canConfirm || (order.buyerConfirmed && !order.isCancelled && order.status != 'delivered'))) _confirmBox(order),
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
                if (order.status == 'delivered' && !order.isPickup) ReturnCard(token: widget.token),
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
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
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
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                decoration: BoxDecoration(
                  color: (o.isCancelled ? kSale : o.status == 'delivered' ? kOk : kOrange).withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(20),
                ),
                child: Text(
                  label,
                  style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12.5, color: o.isCancelled ? kSale : o.status == 'delivered' ? kOk : const Color(0xFFB03A00)),
                ),
              ),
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
      return Column(
        children: [
          Image.asset('assets/brand/st-cancelled.webp', width: 170, fit: BoxFit.contain),
          const Text(
            'الطلب اتلغى',
            style: TextStyle(color: kSale, fontWeight: FontWeight.w800, fontSize: 16),
          ),
        ],
      );
    }
    final current = o.stepIndex;
    const stepArt = <String, String>{
      'pending': 'step-received',
      'confirmed': 'step-received',
      'processing': 'step-packing',
      'shipped': 'step-ontheway',
      'delivered': 'step-delivered',
    };
    final art = stepArt[o.status];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (art != null)
          Center(child: Image.asset('assets/brand/$art.webp', height: 130, fit: BoxFit.contain)),
        const Text('حالة الطلب', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
        const SizedBox(height: 12),
        for (var i = 0; i < o.steps.length; i++)
          IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                SizedBox(
                  width: 26,
                  child: Column(
                    children: [
                      Container(
                        width: 24,
                        height: 24,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: i < current ? kOk : (i == current ? kOrange : kSurface),
                          border: Border.all(color: i <= current ? Colors.transparent : kLine),
                        ),
                        child: Icon(i < current ? LucideIcons.check : (i == current ? LucideIcons.circleDot : LucideIcons.circle), size: 14, color: i <= current ? Colors.white : kMuted),
                      ),
                      if (i < o.steps.length - 1) Expanded(child: Container(width: 2, color: i < current ? kOk : kLine)),
                    ],
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.only(bottom: 16),
                    child: Text(
                      trackStatusLabels[o.steps[i]] ?? o.steps[i],
                      style: TextStyle(fontWeight: i == current ? FontWeight.w800 : FontWeight.w500, color: i <= current ? kNavy : kMuted),
                    ),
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
                OrderItemPhoto(image: it.image, size: 52),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(it.name, style: const TextStyle(fontWeight: FontWeight.w600)),
                      OrderVariantLine(color: it.color, size: it.size, extra: ['x${it.qty}', if (it.isGift) 'هدية']),
                      if (o.status == 'delivered' && it.productId != null)
                        it.reviewed
                            ? const Padding(
                                padding: EdgeInsets.only(top: 6),
                                child: Text('قيّمته ✓', style: TextStyle(color: kOk, fontWeight: FontWeight.w700, fontSize: 12.5)),
                              )
                            : TextButton.icon(
                                onPressed: () => _review(it),
                                style: TextButton.styleFrom(foregroundColor: kOrangeInk, padding: EdgeInsets.zero),
                                icon: const Icon(Icons.star_outline_rounded, size: 19),
                                label: const Text('قيّم المنتج'),
                              ),
                      if (it.askFit && it.productId != null) FitAsk(key: ValueKey('fit-${it.productId}-${it.size}'), token: widget.token, productId: it.productId!, initial: it.fit),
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
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: () => launchUrl(Uri.parse('tel:${o.storePhone}'), mode: LaunchMode.externalApplication),
                  icon: const Icon(LucideIcons.phone, size: 17),
                  label: const Text('اتصل بالمحل'),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: () {
                    final d = o.storePhone!.replaceAll(RegExp(r'[^0-9]'), '');
                    launchUrl(Uri.parse(whatsappLink(d)), mode: LaunchMode.externalApplication);
                  },
                  icon: const Icon(LucideIcons.messageCircle, size: 17, color: Color(0xFF1FA855)),
                  label: const Text('واتساب', style: TextStyle(color: Color(0xFF1FA855))),
                ),
              ),
            ],
          ),
        ],
      ],
    );
  }
}
