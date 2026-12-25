import 'package:flutter/material.dart';

import '../models/owner.dart';
import '../models/order.dart';
import '../theme.dart';
import '../util/format.dart';

/// Colour and icon per order status, shared by the list and the status chip.
({Color ink, Color tint, IconData icon}) orderStatusStyle(String status) {
  switch (status) {
    case 'pending':
      return (ink: const Color(0xFFD9570A), tint: const Color(0xFFFFEDE0), icon: Icons.notifications_active_rounded);
    case 'confirmed':
      return (ink: const Color(0xFF1A56C4), tint: const Color(0xFFE6EFFE), icon: Icons.check_circle_outline_rounded);
    case 'processing':
      return (ink: const Color(0xFF7A3FE0), tint: const Color(0xFFF0E8FF), icon: Icons.inventory_2_rounded);
    case 'shipped':
      return (ink: const Color(0xFF0B7F86), tint: const Color(0xFFE0F5F6), icon: Icons.local_shipping_rounded);
    case 'delivered':
      return (ink: kOk, tint: const Color(0xFFE2F6EC), icon: Icons.task_alt_rounded);
    case 'cancelled':
      return (ink: kSale, tint: const Color(0xFFFDE8E8), icon: Icons.cancel_rounded);
    default:
      return (ink: kNavy, tint: const Color(0xFFE9EEF6), icon: Icons.receipt_long_rounded);
  }
}

/// The order's next step in the shop's words.
String nextStepLabel(OwnerOrderCard o) {
  if (o.deliveryBy == 'pickup') return o.next == 'delivered' ? 'اشتراها' : 'القطعة جاهزة';
  return switch (o.next) {
    'confirmed' => 'تأكيد الطلب',
    'processing' => o.deliveryBy == 'platform' ? 'جاهز، ابعتوا المندوب' : 'بدء التجهيز',
    'shipped' => 'خرج للتوصيل',
    'delivered' => 'اتسلّم',
    _ => '',
  };
}

/// One order in the owner's lists.
class OrderTile extends StatelessWidget {
  const OrderTile({super.key, required this.order, required this.onTap, this.onNext, this.onLongPress, this.selected = false, this.busy = false});

  final OwnerOrderCard order;
  final VoidCallback onTap;

  /// Shows the order's next step as a button under the card.
  final VoidCallback? onNext;
  final VoidCallback? onLongPress;
  final bool selected;
  final bool busy;

  Widget _flag(IconData icon, Color ink, Color tint, String text) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        decoration: BoxDecoration(color: tint, borderRadius: BorderRadius.circular(12)),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          Icon(icon, size: 13, color: ink),
          const SizedBox(width: 4),
          Flexible(child: Text(text, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: ink, fontSize: 11.5, fontWeight: FontWeight.w700))),
        ]),
      );

  @override
  Widget build(BuildContext context) {
    final st = orderStatusStyle(order.status);
    final city = order.city != null && order.city!.isNotEmpty ? order.city! : '';
    return Material(
      color: selected ? const Color(0xFFFFF1E8) : Colors.white,
      borderRadius: BorderRadius.circular(18),
      child: InkWell(
        borderRadius: BorderRadius.circular(18),
        onTap: onTap,
        onLongPress: onLongPress,
        child: Container(
          padding: const EdgeInsets.all(13),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: selected ? kOrange : order.late ? const Color(0xFFF3B4B4) : order.status == 'pending' ? const Color(0xFFFFC9A3) : kLine, width: selected ? 2 : 1),
            boxShadow: const [BoxShadow(color: Color(0x0A03244D), blurRadius: 12, offset: Offset(0, 4))],
          ),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(
            children: [
              Container(width: 46, height: 46, decoration: BoxDecoration(color: selected ? kOrange : st.tint, borderRadius: BorderRadius.circular(15)), child: Icon(selected ? Icons.check_rounded : st.icon, color: selected ? Colors.white : st.ink, size: 24)),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(children: [
                      Flexible(child: Text(order.number, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 15))),
                      const SizedBox(width: 8),
                      StatusChip(status: order.status),
                    ]),
                    const SizedBox(height: 6),
                    Row(children: [
                      const Icon(Icons.person_outline_rounded, size: 14, color: kMuted),
                      const SizedBox(width: 3),
                      Flexible(child: Text(order.customer.isEmpty ? '—' : order.customer, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kNavy, fontSize: 12.5, fontWeight: FontWeight.w600))),
                      if (city.isNotEmpty) ...[
                        const SizedBox(width: 8),
                        const Icon(Icons.place_outlined, size: 14, color: kMuted),
                        const SizedBox(width: 2),
                        Flexible(child: Text(city, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 12.5))),
                      ],
                    ]),
                    const SizedBox(height: 3),
                    Text(formatDateTime(order.createdAt), style: const TextStyle(color: kMuted, fontSize: 11.5)),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                Text(formatEgp(order.total), style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 15.5)),
                const SizedBox(height: 4),
                const Icon(Icons.chevron_left_rounded, color: kMuted, size: 20),
              ]),
            ],
          ),
          if (order.late || order.waitingSwap || order.note.isNotEmpty || order.deliveryBy == 'pickup')
            Padding(
              padding: const EdgeInsets.only(top: 10),
              child: Wrap(spacing: 6, runSpacing: 6, children: [
                if (order.late) _flag(Icons.schedule_rounded, kSale, const Color(0xFFFDE8E8), 'متأخر'),
                if (order.deliveryBy == 'pickup') _flag(Icons.storefront_rounded, const Color(0xFF1A56C4), const Color(0xFFE6EFFE), 'قياس في المحل'),
                if (order.waitingSwap) _flag(Icons.swap_horiz_rounded, const Color(0xFFB27300), const Color(0xFFFFF3D6), 'مستني بديل'),
                if (order.note.isNotEmpty) _flag(Icons.lock_outline_rounded, kMuted, kSurface, order.note),
              ]),
            ),
          if (onNext != null && order.next != null)
            Padding(
              padding: const EdgeInsets.only(top: 10),
              child: FilledButton(
                style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(42)),
                onPressed: busy ? null : onNext,
                child: Text(nextStepLabel(order)),
              ),
            ),
          ]),
        ),
      ),
    );
  }
}

/// Coloured label for an order status.
class StatusChip extends StatelessWidget {
  const StatusChip({super.key, required this.status});

  final String status;

  @override
  Widget build(BuildContext context) {
    final st = orderStatusStyle(status);
    return DecoratedBox(
      decoration: BoxDecoration(color: st.tint, borderRadius: BorderRadius.circular(20)),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          Container(width: 6, height: 6, decoration: BoxDecoration(color: st.ink, shape: BoxShape.circle)),
          const SizedBox(width: 5),
          Text(statusLabel(status), style: TextStyle(color: st.ink, fontSize: 11.5, fontWeight: FontWeight.w800)),
        ]),
      ),
    );
  }
}
