import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';
import '../../widgets/missing_piece.dart';
import '../../widgets/order_item_photo.dart';
import '../../widgets/order_reason.dart';
import 'admin_order_controls.dart';
import 'admin_order_extras.dart';
import 'admin_order_notify.dart';
import '../../models/media.dart';

Color adminStatusColor(String s) {
  switch (s) {
    case 'delivered':
      return kOk;
    case 'cancelled':
      return kSale;
    case 'shipped':
      return kOrange;
    case 'pending':
      return kOrangeInk;
    default:
      return kNavy;
  }
}

/// Small coloured pill with the order status.
class AdminStatusPill extends StatelessWidget {
  const AdminStatusPill(this.status, {super.key});

  final String status;

  @override
  Widget build(BuildContext context) {
    final c = adminStatusColor(status);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
      decoration: BoxDecoration(color: c.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(20)),
      child: Text(adminStatusLabels[status] ?? status, style: TextStyle(color: c, fontSize: 11.5, fontWeight: FontWeight.w800)),
    );
  }
}

/// One order as a list row. Tap opens the details sheet.
class AdminOrderTile extends StatelessWidget {
  const AdminOrderTile({super.key, required this.order});

  final AdminOrder order;

  @override
  Widget build(BuildContext context) {
    final c = adminStatusColor(order.status);
    return Container(
      margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => showAdminOrderSheet(context, order),
        child: IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Container(width: 5, color: c),
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(12, 11, 12, 11),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(child: Text(order.number, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy))),
                          AdminStatusPill(order.status),
                        ],
                      ),
                      const SizedBox(height: 4),
                      Text(order.store, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kNavy, fontSize: 13)),
                      const SizedBox(height: 6),
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              [order.customer, formatDateTime(order.createdAt)].where((e) => e.isNotEmpty).join(' · '),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(color: kMuted, fontSize: 12),
                            ),
                          ),
                          if (order.platformDelivery) const Padding(padding: EdgeInsetsDirectional.only(end: 8), child: Icon(Icons.two_wheeler_outlined, size: 17, color: kMuted)),
                          Text(formatEgp(order.total), style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

Future<void> showAdminOrderSheet(BuildContext context, AdminOrder o, {VoidCallback? onChanged}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    backgroundColor: Colors.white,
    builder: (_) => ConstrainedBox(
      constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.88),
      child: _OrderDetail(order: o, onChanged: onChanged),
    ),
  );
}

String _txt(Object? v) => v == null ? '' : v.toString();
num _num(Object? v) => v is num ? v : (num.tryParse(_txt(v)) ?? 0);

class _OrderDetail extends StatefulWidget {
  const _OrderDetail({required this.order, this.onChanged});

  final AdminOrder order;
  final VoidCallback? onChanged;

  @override
  State<_OrderDetail> createState() => _OrderDetailState();
}

class _OrderDetailState extends State<_OrderDetail> {
  late Future<Map<String, dynamic>> _future = _load();
  String? _status; // after a change made here
  bool _busy = false;
  String? _error;

  Future<Map<String, dynamic>> _load() => context.read<AdminRepository>().orderDetail(widget.order.id);

  Future<void> _move(String next) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final repo = context.read<AdminRepository>();
      // Twist's own deliveries go through the delivery step; everything else is a plain status change
      await (widget.order.platformDelivery && const ['shipped', 'delivered'].contains(next) ? repo.setOrderStatus(widget.order.id, next) : repo.adminSetOrderStatus(widget.order.id, next));
      widget.onChanged?.call();
      if (!mounted) return;
      setState(() {
        _status = next;
        _busy = false;
        _future = _load();
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = errorText(e);
      });
    }
  }

  String _wa(String phone) {
    return whatsappLink(phone);
  }

  Widget _line(String label, String value, {bool bold = false, Color? color}) => value.isEmpty
      ? const SizedBox.shrink()
      : Padding(
          padding: const EdgeInsets.symmetric(vertical: 3),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(width: 88, child: Text(label, style: const TextStyle(color: kMuted, fontSize: 13))),
              Expanded(child: SelectableText(value, style: TextStyle(fontWeight: bold ? FontWeight.w800 : FontWeight.w500, color: color ?? kNavy, fontSize: 13.5))),
            ],
          ),
        );

  @override
  Widget build(BuildContext context) {
    final o = widget.order;
    final status = _status ?? o.status;
    const ladder = {'pending': ('confirmed', 'أكّد الطلب'), 'confirmed': ('processing', 'ابدأ التجهيز'), 'processing': ('shipped', 'خرج للتوصيل'), 'shipped': ('delivered', 'تم التسليم للعميل')};
    return SafeArea(
      child: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snap) {
          final data = snap.data;
          final raw = data?['order'];
          final od = raw is Map ? Map<String, dynamic>.from(raw) : <String, dynamic>{};
          final items = data?['items'] is List ? (data!['items'] as List).whereType<Map>().toList() : <Map>[];
          final live = _status ?? (_txt(od['status']).isEmpty ? status : _txt(od['status']));
          final step = ladder[live];
          final note = [od['notes'], od['note'], od['customer_note']].map(_txt).firstWhere((e) => e.isNotEmpty, orElse: () => '');
          return Column(mainAxisSize: MainAxisSize.min, children: [
            Flexible(child: ListView(
            shrinkWrap: true,
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
            children: [
              Row(
                children: [
                  Expanded(child: Text('طلب ${o.number}', style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w900, color: kNavy))),
                  AdminStatusPill(live),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  if (o.phone.isNotEmpty) ...[
                    Expanded(child: OutlinedButton.icon(onPressed: () => openAppLink(context, 'tel:${o.phone}', external: true), icon: const Icon(Icons.phone_outlined, size: 18), label: const Text('اتصل'))),
                    const SizedBox(width: 10),
                    Expanded(
                      child: OutlinedButton.icon(
                        style: OutlinedButton.styleFrom(foregroundColor: const Color(0xFF1FA855)),
                        onPressed: () => openAppLink(context, _wa(o.phone), external: true),
                        icon: const Icon(Icons.chat_outlined, size: 18),
                        label: const Text('واتساب'),
                      ),
                    ),
                  ],
                ],
              ),
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(14)),
                child: Column(
                  children: [
                    _line('المحل', o.store, bold: true),
                    _line('العميل', o.customer),
                    _line('الموبايل', o.phone),
                    _line('العنوان', o.address),
                    _line('التوصيل', o.platformDelivery ? 'مندوب Twist' : 'المحل'),
                    _line('الوقت', formatDateTime(o.createdAt)),
                    _line('ملاحظة', note),
                  ],
                ),
              ),
              if (data?['trust'] is Map) ...[
                const SizedBox(height: 10),
                TrustChip(level: _txt((data!['trust'] as Map)['level']), label: _txt((data['trust'] as Map)['label']), confirmed: data['buyer_confirmed'] == true),
                Padding(padding: const EdgeInsets.only(top: 4), child: Text(trustDetails(data['trust']), style: const TextStyle(color: kMuted, fontSize: 12.5))),
              ],
              const SizedBox(height: 14),
              const Text('المنتجات', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
              const SizedBox(height: 6),
              if (snap.connectionState != ConnectionState.done)
                const Padding(padding: EdgeInsets.all(16), child: Center(child: CircularProgressIndicator(strokeWidth: 2.5)))
              else if (snap.hasError)
                ErrorView(message: errorText(snap.error), onRetry: () => setState(() {
                  _future = _load();
                }))
              else ...[
                for (final it in items)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 5),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        OrderItemPhoto(image: MediaImage.fromJson(it['image']), size: 52),
                        const SizedBox(width: 8),
                        Container(
                          width: 30,
                          height: 30,
                          alignment: Alignment.center,
                          decoration: BoxDecoration(color: const Color(0xFFFFF0E4), borderRadius: BorderRadius.circular(8)),
                          child: Text('${_num(it['qty']).toInt()}×', style: const TextStyle(color: kOrangeInk, fontWeight: FontWeight.w900, fontSize: 12)),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(_txt(it['name_ar']) + (it['is_gift'] == 1 || it['is_gift'] == true ? ' 🎁' : ''), style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy, fontSize: 13.5)),
                              OrderVariantLine(color: _txt(it['color']), colorName: _txt(it['color_name']), size: _txt(it['size'])),
                              MissingPiece(
                                name: _txt(it['name_ar']),
                                missing: it['missing'] == true,
                                canReport: data?['can_report_missing'] == true,
                                send: (missing) => context.read<AdminRepository>().setPieceMissing(o.id, _num(it['id']).toInt(), missing),
                                onDone: () {
                                  widget.onChanged?.call();
                                  setState(() {
                                    _future = _load();
                                  });
                                },
                              ),
                            ],
                          ),
                        ),
                        Text(formatEgp(_num(it['price']) * _num(it['qty'])), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                      ],
                    ),
                  ),
                const Divider(height: 22),
                _sum('المنتجات', _num(od['subtotal'])),
                if (_num(od['discount']) > 0) _sum('الخصم', -_num(od['discount']), color: kSale),
                _sum('التوصيل', _num(od['shipping'])),
                const SizedBox(height: 4),
                Row(
                  children: [
                    const Text('الإجمالي', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 16)),
                    const Spacer(),
                    Text(formatEgp(_num(od['total']) == 0 ? o.total : _num(od['total'])), style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 18)),
                  ],
                ),
              ],
              if (snap.connectionState == ConnectionState.done && !snap.hasError && data != null)
                AdminOrderExtras(
                  orderId: o.id,
                  data: data,
                  onChanged: () => setState(() {
                    widget.onChanged?.call();
                    _status = null;
                    _future = _load();
                  }),
                ),
              if (snap.connectionState == ConnectionState.done && !snap.hasError)
                Padding(padding: const EdgeInsets.only(top: 10), child: AdminOrderNotify(orderId: o.id, number: _txt(od['number']).isEmpty ? '${o.id}' : _txt(od['number']))),
              if (snap.connectionState == ConnectionState.done && !snap.hasError)
                AdminOrderControls(
                  orderId: o.id,
                  order: od,
                  items: items,
                  status: _txt(od['status']).isEmpty ? status : _txt(od['status']),
                  onChanged: () => setState(() {
                    widget.onChanged?.call();
                    _status = null;
                    _future = _load();
                  }),
                  onDeleted: () {
                    widget.onChanged?.call();
                    Navigator.of(context).pop();
                  },
                ),
            ],
          )),
            if (_error != null) Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 4), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700))),
            if (step != null && snap.connectionState == ConnectionState.done && !snap.hasError)
              Container(
                padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
                decoration: const BoxDecoration(color: Colors.white, border: Border(top: BorderSide(color: kLine))),
                child: FilledButton(
                  style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50), backgroundColor: step.$1 == 'delivered' ? kOk : kOrange),
                  onPressed: _busy ? null : () => _move(step.$1),
                  child: _busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white)) : Text(step.$2, style: const TextStyle(fontWeight: FontWeight.w900)),
                ),
              ),
          ]);
        },
      ),
    );
  }

  Widget _sum(String label, num v, {Color? color}) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 2),
        child: Row(
          children: [
            Text(label, style: const TextStyle(color: kMuted)),
            const Spacer(),
            Text(v < 0 ? '- ${formatEgp(-v)}' : formatEgp(v), style: TextStyle(fontWeight: FontWeight.w700, color: color ?? kNavy)),
          ],
        ),
      );
}
