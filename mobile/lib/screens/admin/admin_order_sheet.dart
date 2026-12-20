import 'package:flutter/material.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/format.dart';

/// One order as a list row. Tap opens the details sheet.
class AdminOrderTile extends StatelessWidget {
  const AdminOrderTile({super.key, required this.order});

  final AdminOrder order;

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
      elevation: 0,
      color: Colors.white,
      child: ListTile(
        onTap: () => showAdminOrderSheet(context, order),
        title: Text('${order.number} · ${order.store}', maxLines: 1, overflow: TextOverflow.ellipsis),
        subtitle: Text('${order.customer} · ${formatDateTime(order.createdAt)}'),
        trailing: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            Text(formatEgp(order.total), style: const TextStyle(fontWeight: FontWeight.w700)),
            Text(order.statusLabel, style: const TextStyle(fontSize: 12, color: kMuted)),
          ],
        ),
      ),
    );
  }
}

void showAdminOrderSheet(BuildContext context, AdminOrder o) {
  Widget row(String label, String value) => value.isEmpty
      ? const SizedBox.shrink()
      : Padding(
          padding: const EdgeInsets.symmetric(vertical: 4),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(width: 90, child: Text(label, style: const TextStyle(color: kMuted))),
              Expanded(child: SelectableText(value)),
            ],
          ),
        );

  showModalBottomSheet<void>(
    context: context,
    showDragHandle: true,
    builder: (_) => Padding(
      padding: const EdgeInsets.fromLTRB(20, 0, 20, 28),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('طلب ${o.number}', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
          const SizedBox(height: 8),
          row('الحالة', o.statusLabel),
          row('المحل', o.store),
          row('العميل', o.customer),
          row('الموبايل', o.phone),
          row('العنوان', o.address),
          row('الإجمالي', formatEgp(o.total)),
          row('التوصيل', o.platformDelivery ? 'Twist' : 'المحل'),
          row('الوقت', formatDateTime(o.createdAt)),
        ],
      ),
    ),
  );
}
