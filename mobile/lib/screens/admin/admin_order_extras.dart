import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';

String _t(Object? v) => v == null ? '' : v.toString();
num _n(Object? v) => v is num ? v : (num.tryParse(_t(v)) ?? 0);
Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List<Map<String, dynamic>> _l(Object? v) => v is List ? v.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : [];

String _wa(String phone) {
  var d = phone.replaceAll(RegExp(r'[^0-9]'), '');
  if (d.startsWith('0')) d = '20${d.substring(1)}';
  return 'https://wa.me/$d';
}

/// The parts of the web order sheet the first mobile version was missing: the pickup shop (call / map),
/// the shop's payout, "let Twist deliver", store notes of a multi-shop basket and the order history.
class AdminOrderExtras extends StatefulWidget {
  const AdminOrderExtras({super.key, required this.orderId, required this.data, required this.onChanged});

  final int orderId;
  final Map<String, dynamic> data;
  final VoidCallback onChanged;

  @override
  State<AdminOrderExtras> createState() => _AdminOrderExtrasState();
}

class _AdminOrderExtrasState extends State<AdminOrderExtras> {
  bool _busy = false;

  AdminRepository get _repo => context.read<AdminRepository>();

  void _toast(String m) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(m)));

  Future<void> _run(Future<dynamic> Function() job, String done) async {
    setState(() => _busy = true);
    try {
      await job();
      if (!mounted) return;
      _toast(done);
      widget.onChanged();
    } catch (e) {
      if (mounted) _toast(errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  /// A section that opens on tap, so the sheet stays short. [hint] is what matters when it is closed.
  Widget _box(String title, List<Widget> children, {String hint = '', IconData icon = Icons.info_outline, bool open = false}) => Container(
        margin: const EdgeInsets.only(top: 8),
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
        child: Theme(
          data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
          child: Material(
            color: Colors.transparent,
            child: ExpansionTile(
              key: PageStorageKey('order-${widget.orderId}-$title'),
              initiallyExpanded: open,
              dense: true,
              leading: Icon(icon, size: 20, color: kNavy),
              title: Text(title, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 13.5)),
              subtitle: hint.isEmpty ? null : Text(hint, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 12)),
              childrenPadding: const EdgeInsets.fromLTRB(14, 0, 14, 12),
              expandedCrossAxisAlignment: CrossAxisAlignment.start,
              children: children,
            ),
          ),
        ),
      );

  String _eventText(String note) {
    if (note.startsWith('@note: ')) return '📝 ${note.substring(7)}';
    if (note.startsWith('@admin: merged {')) return 'اتدمج في توصيل واحد';
    if (note.startsWith('@admin: ')) return note.substring(8);
    return note;
  }

  @override
  Widget build(BuildContext context) {
    final d = widget.data;
    final o = _m(d['order']);
    final status = _t(o['status']);
    final platform = _t(o['delivery_by']) == 'platform';
    final inGroup = _t(o['delivery_group']).isNotEmpty;
    final payout = _m(d['payout']);
    final events = _l(d['events']);
    final notes = _l(d['storeNotes']);
    final basket = _m(d['basket']);
    final storePhone = _t(o['store_phone']);
    final storeMap = _t(o['store_map']);
    final canSwitch = !platform && const ['pending', 'confirmed', 'processing'].contains(status);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      _box('المحل (الاستلام)', [
        Text(_t(o['store_name']), style: const TextStyle(fontWeight: FontWeight.w700)),
        if (_t(o['store_address']).isNotEmpty) Text(_t(o['store_address']), style: const TextStyle(color: kMuted, fontSize: 13)),
        const SizedBox(height: 8),
        Wrap(spacing: 8, runSpacing: 6, children: [
          if (storePhone.isNotEmpty) OutlinedButton.icon(onPressed: () => openAppLink(context, 'tel:$storePhone', external: true), icon: const Icon(Icons.phone_outlined, size: 17), label: Text(storePhone)),
          if (storePhone.isNotEmpty) OutlinedButton.icon(style: OutlinedButton.styleFrom(foregroundColor: const Color(0xFF1FA855)), onPressed: () => openAppLink(context, '${_wa(storePhone)}?text=${Uri.encodeComponent('بخصوص الطلب ${_t(o['number'])}')}', external: true), icon: const Icon(Icons.chat_outlined, size: 17), label: const Text('واتساب')),
          if (storeMap.isNotEmpty) OutlinedButton.icon(onPressed: () => openAppLink(context, storeMap, external: true), icon: const Icon(Icons.map_outlined, size: 17), label: const Text('الخريطة')),
        ]),
      ], icon: Icons.storefront_outlined, hint: _t(o['store_name'])),
      if (basket.isNotEmpty)
        _box('سلة متعددة المحلات', [
          Text('${_n(basket['count']).round()} محلات · الشحن ${formatEgp(_n(basket['shipping']))} · الإجمالي ${formatEgp(_n(basket['total']))}', style: const TextStyle(fontWeight: FontWeight.w600)),
        ], icon: Icons.shopping_basket_outlined, open: true),
      if (notes.isNotEmpty)
        _box('تعليمات المحلات', [
          for (final n in notes) Padding(padding: const EdgeInsets.only(bottom: 4), child: Text('${_t(n['store_name'])} (${_t(n['number'])}): ${_t(n['note'])}', style: const TextStyle(fontSize: 13))),
        ], icon: Icons.sticky_note_2_outlined, open: true),
      if (payout.isNotEmpty)
        _box('حساب المحل', [
          Row(children: [const Text('عمولة تويست', style: TextStyle(color: kMuted)), const Spacer(), Text('${_n(payout['rate'])}٪ · ${formatEgp(_n(payout['commission']))}')]),
          if (payout['applies'] == true) Row(children: [const Text('المستحق للمحل', style: TextStyle(fontWeight: FontWeight.w800)), const Spacer(), Text(formatEgp(_n(payout['due'])), style: const TextStyle(fontWeight: FontWeight.w900))]),
          const SizedBox(height: 8),
          if (payout['applies'] != true)
            const Text('استلام من المحل (حجز): مفيش عمولة ولا دفع من تويست للأوردر ده.', style: TextStyle(color: kMuted, fontSize: 12.5))
          else if (_t(payout['paidAt']).isNotEmpty) ...[
            Text('اتدفع للمحل ${formatEgp(_n(payout['paid']))} · ${formatDateTime(serverTimeIso(_t(payout['paidAt'])))}', style: const TextStyle(color: kMuted, fontSize: 12.5)),
            if (_n(payout['owedBack']) > 0) Padding(padding: const EdgeInsets.only(top: 6), child: Text('محتاج استرجاع ${formatEgp(_n(payout['owedBack']))} من المحل', style: const TextStyle(color: kSale, fontWeight: FontWeight.w800))),
            const SizedBox(height: 6),
            OutlinedButton(onPressed: _busy ? null : () => _run(() => _repo.adminCall('POST', '/orders/${widget.orderId}/shop-payout', body: {'paid': false}), 'اتلغى تسجيل الدفع'), child: const Text('إلغاء تسجيل الدفع')),
          ] else if (status != 'cancelled')
            FilledButton(onPressed: _busy ? null : () => _run(() => _repo.adminCall('POST', '/orders/${widget.orderId}/shop-payout', body: {'paid': true}), 'اتسجّل إن المحل اتدفع له'), child: Text('اتدفع للمحل (${formatEgp(_n(payout['due']))})')),
        ],
            icon: Icons.account_balance_wallet_outlined,
            hint: payout['applies'] != true ? 'استلام من المحل' : (_t(payout['paidAt']).isNotEmpty ? 'اتدفع للمحل' : 'المستحق ${formatEgp(_n(payout['due']))}'),
            open: _n(payout['owedBack']) > 0),
      if (events.isNotEmpty)
        _box('سجل الطلب', [
          for (final e in events)
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                SizedBox(width: 96, child: Text(formatDateTime(serverTimeIso(_t(e['created_at']))), style: const TextStyle(color: kMuted, fontSize: 11.5))),
                Expanded(child: Text('${adminStatusLabels[_t(e['status'])] ?? _t(e['status'])}${_t(e['note']).isEmpty ? '' : ' — ${_eventText(_t(e['note']))}'}', style: const TextStyle(fontSize: 12.5))),
              ]),
            ),
        ], icon: Icons.history_rounded, hint: '${events.length} حركة'),
      if (inGroup && platform)
        Padding(padding: const EdgeInsets.only(top: 14), child: Text('توصيل سلة Twist موحّد لكل المحلات.', style: TextStyle(color: kNavy.withValues(alpha: 0.8), fontWeight: FontWeight.w600)))
      else if (canSwitch)
        Padding(
          padding: const EdgeInsets.only(top: 14),
          child: FilledButton.icon(
            onPressed: _busy ? null : () => _run(() => _repo.adminCall('PATCH', '/orders/${widget.orderId}/delivery', body: {'delivery_by': 'platform'}), 'اتحوّل لتوصيل Twist'),
            icon: const Icon(Icons.two_wheeler_outlined),
            label: const Text('خلّي Twist توصّله'),
          ),
        ),
    ]);
  }
}
