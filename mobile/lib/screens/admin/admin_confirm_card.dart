import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../api/api_client.dart';
import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';
import '../../widgets/order_reason.dart';

String _t(Object? v) => v == null ? '' : v.toString();
num _n(Object? v) => v is num ? v : (num.tryParse(_t(v)) ?? 0);
Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List<Map<String, dynamic>> _l(Object? v) => v is List ? v.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : <Map<String, dynamic>>[];

/// Home card «طلبات محتاجة تأكيد»: who to call before the courier goes out, and why orders are lost.
/// Always visible (also when empty or failing) and refreshed every minute.
class AdminConfirmCard extends StatefulWidget {
  const AdminConfirmCard({super.key});

  @override
  State<AdminConfirmCard> createState() => _AdminConfirmCardState();
}

class _AdminConfirmCardState extends State<AdminConfirmCard> {
  Map<String, dynamic>? _data;
  Map<String, dynamic>? _report;
  Object? _error;
  bool _why = false;
  int _busy = 0;
  Timer? _timer;

  AdminRepository get _repo => context.read<AdminRepository>();

  @override
  void initState() {
    super.initState();
    _load();
    _timer = Timer.periodic(const Duration(minutes: 1), (_) => _load());
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final d = _m(await _repo.adminCall('GET', '/orders/to-confirm'));
      if (mounted) {
        setState(() {
          _data = d;
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  Future<void> _openReport() async {
    setState(() => _why = true);
    try {
      final r = _m(await _repo.adminCall('GET', '/orders/reasons-report', query: {'days': '30'}));
      if (mounted) setState(() => _report = r);
    } catch (e) {
      if (mounted) {
        setState(() => _why = false);
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
      }
    }
  }

  Future<void> _confirm(Map<String, dynamic> o) async {
    final id = _n(o['id']).toInt();
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = id);
    try {
      await _repo.adminCall('POST', '/orders/$id/buyer-confirm', body: <String, dynamic>{});
      messenger.showSnackBar(SnackBar(content: Text('اتسجّل إن العميل أكّد ${_t(o['number'])}')));
      await _load();
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _busy = 0);
    }
  }

  String _waLink(Map<String, dynamic> o) {
    final first = _t(o['customer_name']).trim().split(' ').first;
    final text = 'أهلاً $first 👋 معاك Twist. طلبك ${_t(o['number'])} بإجمالي ${_n(o['total']).round()} ج.م جاهز نبدأ فيه.\nأكّده أو عدّل بياناتك من هنا: https://twistegy.com/track/${_t(o['track_token'])}';
    var d = _t(o['phone']).replaceAll(RegExp(r'[^0-9]'), '');
    if (d.startsWith('0')) d = '20${d.substring(1)}';
    return 'https://wa.me/$d?text=${Uri.encodeComponent(text)}';
  }

  @override
  Widget build(BuildContext context) {
    final err = _error;
    if (err is ApiException && err.statusCode == 403) return const SizedBox.shrink(); // a team member without access to orders
    final data = _data;
    final items = _l(data?['items']);
    final total = _n(data?['total']).toInt();
    final red = _n(data?['red']).toInt();
    return Container(
      margin: const EdgeInsets.only(top: 14),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20), border: Border.all(color: kLine)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Row(children: [
          Icon(Icons.verified_user_outlined, color: kNavy),
          SizedBox(width: 8),
          Expanded(child: Text('طلبات محتاجة تأكيد', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 15.5))),
        ]),
        const SizedBox(height: 4),
        Wrap(spacing: 6, children: [
          ChoiceChip(label: const Text('كلّمهم'), selected: !_why, onSelected: (_) => setState(() => _why = false)),
          ChoiceChip(label: const Text('ليه الطلبات بتضيع؟'), selected: _why, onSelected: (_) => _openReport()),
        ]),
        const SizedBox(height: 6),
        if (_why)
          _reportView()
        else if (data == null && err == null)
          const LinearProgressIndicator(minHeight: 2, color: kOrange)
        else if (data == null)
          Row(children: [
            Expanded(child: Text(err is ApiException && err.statusCode == 404 ? 'السيرفر لسه على نسخة قديمة. اعمل deploy للسيرفر وهتشتغل.' : 'مقدرناش نجيب القائمة: ${errorText(err)}', style: const TextStyle(color: kSale, fontSize: 12.5))),
            TextButton(onPressed: _load, child: const Text('جرّب تاني')),
          ])
        else if (items.isEmpty)
          const Padding(padding: EdgeInsets.symmetric(vertical: 8), child: Text('كل الطلبات المفتوحة مؤكدة أو من عملاء موثوقين 👌', style: TextStyle(color: kOk, fontWeight: FontWeight.w700)))
        else ...[
          Text('$total طلب بقيمة ${formatEgp(_n(data['value']))} العميل لسه ماأكدهمش${red > 0 ? ' · $red خطر' : ''}', style: const TextStyle(color: kMuted, fontSize: 12.5, height: 1.5)),
          const SizedBox(height: 8),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              for (final o in items) Padding(padding: const EdgeInsetsDirectional.only(end: 10), child: _row(o)),
            ]),
          ),
        ],
      ]),
    );
  }

  /// One order as a narrow card: they stand side by side and scroll sideways, so the list never pushes the page down.
  Widget _row(Map<String, dynamic> o) {
    final trust = _m(o['trust']);
    final id = _n(o['id']).toInt();
    final stores = o['stores'] is List ? (o['stores'] as List).map(_t).join('، ') : '';
    Widget line(String text, TextStyle style) => Text(text, maxLines: 1, overflow: TextOverflow.ellipsis, style: style);
    return Container(
      width: 224,
      padding: const EdgeInsets.fromLTRB(12, 10, 12, 8),
      decoration: BoxDecoration(color: kBg, borderRadius: BorderRadius.circular(14), border: Border.all(color: trust['level'] == 'red' ? kSale.withValues(alpha: 0.4) : kLine)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(child: line(_t(o['customer_name']), const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 13.5))),
          const SizedBox(width: 6),
          Text(formatEgp(_n(o['total'])), style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 13.5)),
        ]),
        line(['#${_t(o['number'])}', _t(o['city'])].where((e) => e.isNotEmpty).join(' · '), const TextStyle(color: kMuted, fontSize: 11.5)),
        line(stores, const TextStyle(color: kMuted, fontSize: 11.5)),
        const SizedBox(height: 6),
        TrustChip(level: _t(trust['level']), label: _t(trust['label'])),
        const SizedBox(height: 3),
        line(trustDetails(trust), const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600)),
        const SizedBox(height: 4),
        Row(children: [
          IconButton.filled(
            tooltip: 'اتصل',
            visualDensity: VisualDensity.compact,
            style: IconButton.styleFrom(backgroundColor: kNavy, foregroundColor: Colors.white),
            iconSize: 18,
            onPressed: () => openAppLink(context, 'tel:${_t(o['phone'])}', external: true),
            icon: const Icon(Icons.phone_outlined),
          ),
          IconButton.filled(
            tooltip: 'واتساب بلينك التأكيد',
            visualDensity: VisualDensity.compact,
            style: IconButton.styleFrom(backgroundColor: const Color(0xFF128C4A), foregroundColor: Colors.white),
            iconSize: 18,
            onPressed: () => openAppLink(context, _waLink(o), external: true),
            icon: const Icon(Icons.chat_outlined),
          ),
          const SizedBox(width: 4),
          Expanded(
            child: OutlinedButton(
              style: OutlinedButton.styleFrom(minimumSize: const Size(0, 38), padding: const EdgeInsets.symmetric(horizontal: 6)),
              onPressed: _busy == id ? null : () => _confirm(o),
              child: const FittedBox(fit: BoxFit.scaleDown, child: Text('كلّمته وأكّد')),
            ),
          ),
        ]),
      ]),
    );
  }

  Widget _reportView() {
    final r = _report;
    if (r == null) return const LinearProgressIndicator(minHeight: 2, color: kOrange);
    Widget list(String title, List<Map<String, dynamic>> rows) => rows.isEmpty
        ? const SizedBox.shrink()
        : Padding(
            padding: const EdgeInsets.only(top: 12),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
              for (final x in rows.take(6))
                Padding(
                  padding: const EdgeInsets.only(top: 6),
                  child: Row(children: [
                    Expanded(child: Text(_t(x['label']), maxLines: 1, overflow: TextOverflow.ellipsis)),
                    Text(_n(x['value']) > 0 ? '${_n(x['count']).toInt()} · ${formatEgp(_n(x['value']))}' : '${_n(x['count']).toInt()}', style: const TextStyle(fontWeight: FontWeight.w700)),
                  ]),
                ),
            ]),
          );
    final unknown = _n(r['unspecified']).toInt();
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text('آخر 30 يوم: اتلغى ${_n(r['cancelled']).toInt()} من ${_n(r['orders']).toInt()} طلب (${_n(r['rate'])}٪) بقيمة ${formatEgp(_n(r['value']))}${unknown > 0 ? ' · $unknown من غير سبب مسجّل' : ''}', style: const TextStyle(height: 1.6, fontWeight: FontWeight.w600)),
      list('أسباب الإلغاء', _l(r['reasons'])),
      list('أكتر محلات فيها إلغاء', _l(r['stores'])),
      list('ليه التوصيل فشل', _l(r['attempts'])),
    ]);
  }
}
