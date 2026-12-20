import 'package:flutter/material.dart';

import '../models/owner.dart';
import '../models/order.dart';
import '../theme.dart';
import '../util/format.dart';

/// One order in the owner's lists.
class OrderTile extends StatelessWidget {
  const OrderTile({super.key, required this.order, required this.onTap});

  final OwnerOrderCard order;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final subtitle = [
      order.customer,
      if (order.city != null && order.city!.isNotEmpty) order.city!,
      formatDateTime(order.createdAt),
    ].where((s) => s.isNotEmpty).join(' · ');
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(14),
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Text(order.number, style: const TextStyle(fontWeight: FontWeight.w700)),
                        const SizedBox(width: 8),
                        StatusChip(status: order.status),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Text(subtitle, style: const TextStyle(color: kMuted, fontSize: 13)),
                  ],
                ),
              ),
              Text(formatEgp(order.total), style: const TextStyle(fontWeight: FontWeight.w700)),
            ],
          ),
        ),
      ),
    );
  }
}

/// Coloured label for an order status.
class StatusChip extends StatelessWidget {
  const StatusChip({super.key, required this.status});

  final String status;

  Color get _color {
    switch (status) {
      case 'delivered':
        return kOk;
      case 'cancelled':
        return kSale;
      case 'shipped':
        return kGold;
      default:
        return kInk;
    }
  }

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: _color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        child: Text(
          statusLabel(status),
          style: TextStyle(color: _color, fontSize: 12, fontWeight: FontWeight.w600),
        ),
      ),
    );
  }
}
