import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../models/order.dart';
import '../../models/owner.dart';
import '../../widgets/app_chrome.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';
import '../../widgets/order_tile.dart';
import '../../widgets/order_item_photo.dart';

const _actionLabels = <String, String>{
  'confirmed': 'تأكيد الطلب',
  'processing': 'بدء التجهيز',
  'shipped': 'خرج للتوصيل',
  'delivered': 'تم التسليم',
  'cancelled': 'إلغاء الطلب',
};

/// One order: customer, items, totals, timeline, and the status actions the server allows.
/// Pops with `true` when the status changed, so the list can refresh.
class OrderDetailScreen extends StatefulWidget {
  const OrderDetailScreen({super.key, required this.orderId});

  final int orderId;

  @override
  State<OrderDetailScreen> createState() => _OrderDetailScreenState();
}

class _OrderDetailScreenState extends State<OrderDetailScreen> {
  late Future<OwnerOrderDetail> _future;
  bool _changed = false;
  bool _acting = false;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<OwnerOrderDetail> _load() => context.read<Repository>().ownerOrder(widget.orderId);

  void _reload() => setState(() => _future = _load());

  Future<void> _setStatus(OwnerOrderDetail order, String status) async {
    final isCancel = status == 'cancelled';
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(_actionLabels[status] ?? 'تغيير الحالة'),
        content: Text(
          isCancel
              ? 'متأكد إنك عايز تلغي الطلب ${order.number}؟ الكمية هترجع للمخزن.'
              : 'تغيير حالة الطلب ${order.number} إلى "${statusLabel(status)}"؟',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('لا'),
          ),
          FilledButton(
            style: isCancel ? FilledButton.styleFrom(backgroundColor: kSale) : null,
            onPressed: () => Navigator.pop(dialogContext, true),
            child: const Text('تأكيد'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;

    setState(() => _acting = true);
    try {
      await context.read<Repository>().setOrderStatus(order.id, status);
      if (!mounted) return;
      _changed = true;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('الحالة بقت: ${statusLabel(status)}')),
      );
      _reload();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _acting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    // Both the back arrow and the system back gesture return whether the status changed.
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) Navigator.of(context).pop(_changed);
      },
      child: Scaffold(
        appBar: navyAppBar(title: 'تفاصيل الطلب'),
        body: FutureBuilder<OwnerOrderDetail>(
          future: _future,
          builder: (context, snapshot) {
            if (snapshot.connectionState != ConnectionState.done) return const LoadingView();
            if (snapshot.hasError) {
              return ErrorView(message: errorText(snapshot.error), onRetry: _reload);
            }
            return _body(snapshot.requireData);
          },
        ),
      ),
    );
  }

  Widget _body(OwnerOrderDetail o) {
    return Column(
      children: [
        Expanded(
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Row(
                children: [
                  Text(o.number, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                  const SizedBox(width: 10),
                  StatusChip(status: o.status),
                  const Spacer(),
                  Text(formatDateTime(o.createdAt), style: const TextStyle(color: kMuted)),
                ],
              ),
              const SizedBox(height: 16),
              _card(
                title: 'العميل',
                children: [
                  Text(o.customerName, style: const TextStyle(fontWeight: FontWeight.w700)),
                  if (o.phone != null)
                    Row(
                      children: [
                        Text(o.phone!, textDirection: TextDirection.ltr),
                        IconButton(
                          tooltip: 'انسخ الرقم',
                          visualDensity: VisualDensity.compact,
                          icon: const Icon(Icons.copy_outlined, size: 18),
                          onPressed: () async {
                            final messenger = ScaffoldMessenger.of(context);
                            await Clipboard.setData(ClipboardData(text: o.phone!));
                            messenger.showSnackBar(
                              const SnackBar(content: Text('اتنسخ الرقم')),
                            );
                          },
                        ),
                      ],
                    ),
                  if (o.phone != null && o.phone!.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 6),
                      child: Row(
                        children: [
                          Expanded(child: OutlinedButton.icon(onPressed: () => openAppLink(context, 'tel:${o.phone}', external: true), icon: const Icon(Icons.phone_outlined, size: 18), label: const Text('اتصل'))),
                          const SizedBox(width: 10),
                          Expanded(
                            child: OutlinedButton.icon(
                              style: OutlinedButton.styleFrom(foregroundColor: const Color(0xFF1FA855)),
                              onPressed: () => openAppLink(context, whatsappLink(o.phone!), external: true),
                              icon: const Icon(Icons.chat_outlined, size: 18),
                              label: const Text('واتساب'),
                            ),
                          ),
                        ],
                      ),
                    ),
                  Text(
                    [o.governorate, o.city].where((s) => s != null && s.isNotEmpty).join(' · '),
                    style: const TextStyle(color: kMuted),
                  ),
                  if (o.address != null && o.address!.isNotEmpty)
                    Text(o.address!, style: const TextStyle(color: kMuted)),
                  if (o.notes != null && o.notes!.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.only(top: 6),
                      child: Text('ملاحظات: ${o.notes}'),
                    ),
                ],
              ),
              const SizedBox(height: 12),
              _card(
                title: 'المنتجات',
                children: [
                  for (final item in o.items)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 6),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          OrderItemPhoto(image: item.image, size: 52),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text('${item.qty} × ${item.name.pick()}'),
                                OrderVariantLine(color: item.color, size: item.size),
                              ],
                            ),
                          ),
                          Text(formatEgp(item.price * item.qty)),
                        ],
                      ),
                    ),
                  const Divider(height: 20),
                  if (o.subtotal != null) _row('المجموع الفرعي', formatEgp(o.subtotal!)),
                  if ((o.discount ?? 0) > 0) _row('الخصم', '- ${formatEgp(o.discount!)}'),
                  if (o.shipping != null) _row('التوصيل', formatEgp(o.shipping!)),
                  _row('الإجمالي', formatEgp(o.total), bold: true),
                ],
              ),
              const SizedBox(height: 12),
              if (o.events.isNotEmpty)
                _card(
                  title: 'السجل',
                  children: [
                    for (final e in o.events)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 4),
                        child: Row(
                          children: [
                            Expanded(child: Text(statusLabel(e.status))),
                            Text(formatDateTime(e.createdAt), style: const TextStyle(color: kMuted)),
                          ],
                        ),
                      ),
                  ],
                ),
            ],
          ),
        ),
        if (o.next.isNotEmpty)
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
              child: Wrap(
                spacing: 10,
                runSpacing: 10,
                children: [
                  for (final status in o.next)
                    SizedBox(
                      width: o.next.length == 1 ? double.infinity : null,
                      child: status == 'cancelled'
                          ? OutlinedButton(
                              style: OutlinedButton.styleFrom(foregroundColor: kSale),
                              onPressed: _acting ? null : () => _setStatus(o, status),
                              child: Text(_actionLabels[status] ?? statusLabel(status)),
                            )
                          : FilledButton(
                              onPressed: _acting ? null : () => _setStatus(o, status),
                              child: Text(_actionLabels[status] ?? statusLabel(status)),
                            ),
                    ),
                ],
              ),
            ),
          ),
      ],
    );
  }

  Widget _card({required String title, required List<Widget> children}) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: const TextStyle(fontWeight: FontWeight.w800)),
          const SizedBox(height: 8),
          ...children,
        ],
      ),
    );
  }

  Widget _row(String label, String value, {bool bold = false}) {
    final style = TextStyle(fontWeight: bold ? FontWeight.w800 : FontWeight.w500);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: Row(children: [Text(label, style: style), const Spacer(), Text(value, style: style)]),
    );
  }
}
