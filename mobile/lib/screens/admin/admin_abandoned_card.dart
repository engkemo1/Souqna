import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../api/api_client.dart';
import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';
import 'admin_visit_sheet.dart';
import 'admin_visitors_screen.dart';

num _n(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);
String _t(Object? v) => v == null ? '' : v.toString();

/// Always on the home screen (also when empty or failing) and refreshed every minute.
/// Home card: the visitors who left a cart, newest first, each with a one-tap offer or WhatsApp follow-up.
class AdminAbandonedCard extends StatefulWidget {
  const AdminAbandonedCard({super.key});

  @override
  State<AdminAbandonedCard> createState() => _AdminAbandonedCardState();
}

class _AdminAbandonedCardState extends State<AdminAbandonedCard> {
  static const _ranges = {'today': 'النهاردة', '7d': '7 أيام', '30d': '30 يوم'};
  String _range = '7d';
  bool _busy = true;
  int _req = 0;
  Map<String, dynamic>? _data;
  Map<String, dynamic>? _recovery;
  Object? _error;
  Timer? _timer;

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
    final my = ++_req;
    final repo = context.read<AdminRepository>();
    try {
      final d = await repo.abandonedCarts(limit: 20, range: _range);
      if (!mounted || my != _req) return;
      setState(() {
        _data = d;
        _error = null;
        _busy = false;
      });
    } catch (e) {
      if (!mounted || my != _req) return;
      setState(() {
        _error = e;
        _busy = false;
      });
      return;
    }
    try {
      final r = await repo.recoveryStats();
      if (mounted) setState(() => _recovery = r);
    } catch (_) {
      // The statistics line is optional.
    }
  }

  void _show({String? range}) {
    setState(() {
      if (range != null) _range = range;
      _busy = true;
    });
    _load();
  }

  String _ago(String iso) {
    final d = DateTime.tryParse(iso.contains('T') ? iso : '${iso.replaceFirst(' ', 'T')}Z');
    if (d == null) return '';
    final m = DateTime.now().toUtc().difference(d.toUtc()).inMinutes;
    if (m < 1) return 'دلوقتي';
    if (m < 60) return 'من $m دقيقة';
    if (m < 1440) return 'من ${m ~/ 60} ساعة';
    return 'من ${m ~/ 1440} يوم';
  }

  @override
  Widget build(BuildContext context) {
    final err = _error;
    if (err is ApiException && err.statusCode == 403) return const SizedBox.shrink(); // a team member without access to visitors
    final d = _data ?? const <String, dynamic>{};
    final items = (d['items'] as List? ?? const []).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
    final reach = _n(d['reachable']).toInt();
    final total = _n(d['total']).toInt();
    return Container(
      margin: const EdgeInsets.only(top: 14),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: const Color(0xFFFFF8EC), borderRadius: BorderRadius.circular(20), border: Border.all(color: const Color(0xFFF3D9A6))),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          const Icon(Icons.shopping_cart_outlined, color: Color(0xFFB03A00)),
          const SizedBox(width: 8),
          const Expanded(child: Text('سلات متروكة محتاجة متابعة', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 15.5))),
          TextButton(
            onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const AdminVisitorsScreen())),
            child: const Text('كل الزوار'),
          ),
        ]),
        Wrap(spacing: 6, children: [
          for (final r in _ranges.entries) ChoiceChip(label: Text(r.value), selected: _range == r.key, onSelected: (_) => _show(range: r.key)),
        ]),
        const SizedBox(height: 4),
        if (_busy) const LinearProgressIndicator(minHeight: 2, color: kOrange),
        if (err != null)
          Row(children: [
            Expanded(child: Text(err is ApiException && err.statusCode == 404 ? 'السيرفر لسه على نسخة قديمة. اعمل deploy للسيرفر وهتشتغل.' : 'مقدرناش نجيب السلات: ${errorText(err)}', style: const TextStyle(color: kSale, fontSize: 12.5))),
            TextButton(onPressed: () => _show(), child: const Text('جرّب تاني')),
          ])
        else if (_data != null && total == 0)
          const Padding(padding: EdgeInsets.symmetric(vertical: 10), child: Text('مفيش حد سايب سلة في الفترة دي 👌', style: TextStyle(color: kOk, fontWeight: FontWeight.w700)))
        else if (_data != null)
          Text('$total زائر سابوا سلات بقيمة ${formatEgp(_n(d['value']))} · $reach منهم نقدر نكلمهم', style: const TextStyle(color: kMuted, fontSize: 12.5, height: 1.5)),
        const SizedBox(height: 4),
        _stats(),
        const SizedBox(height: 4),
        if (items.isNotEmpty)
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              for (final v in items) Padding(padding: const EdgeInsetsDirectional.only(end: 10), child: _row(v)),
            ]),
          ),
      ]),
    );
  }

  /// «آخر 30 يوم»: offers sent, who came back and bought, and the money.
  Widget _stats() {
    final d = _recovery;
    if (d == null || _n(d['sent']) == 0) return const SizedBox.shrink();
    final rate = d['rate'] == null ? '' : ' (${_n(d['rate'])}٪)';
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(color: const Color(0xFFE6F6EC), borderRadius: BorderRadius.circular(12)),
      child: Text('آخر 30 يوم: بعتنا ${_n(d['sent']).toInt()} عرض · ${_n(d['used']).toInt()} رجعوا واشتروا$rate · إيراد راجع ${formatEgp(_n(d['revenue']))}', style: const TextStyle(fontSize: 12.5, height: 1.5, color: Color(0xFF14532D), fontWeight: FontWeight.w700)),
    );
  }

  Widget _row(Map<String, dynamic> v) {
    final phone = _t(v['phone']);
    final name = _t(v['name']);
    final itemsText = _t(v['items']);
    final value = _n(v['cart_value']);
    final sent = _t(v['offer_at']).isNotEmpty;
    final used = _n(v['offer_used']) > 0;
    final stopped = v['opted_out'] == true;
    final first = name.trim().split(' ').first;
    final wa = 'أهلاً ${first.isEmpty ? 'يا فندم' : first} 👋 سلتك على Twist لسه فيها: ${itemsText.isEmpty ? 'منتجاتك' : itemsText} (إجمالي ${value.round()} ج.م). محتاج مساعدة تكمّل طلبك؟\nكمّل طلبك من هنا: https://twistegy.com/market-cart?src=whatsapp&camp=cart_recovery';
    final state = used ? 'اشترى بالعرض 🎉' : (stopped ? 'موقّف الرسايل' : (sent ? 'اتبعتله عرض ${_ago(_t(v['offer_at']))}' : ''));
    return SizedBox(
      width: 200,
      child: Material(
        color: Colors.white,
        clipBehavior: Clip.antiAlias,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: const BorderSide(color: kLine)),
        child: InkWell(
          onTap: () => showVisitSheet(context, _t(v['id']), onChanged: _load),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 6),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(child: Text(name.isEmpty ? 'زائر مجهول' : name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 13.5))),
          const SizedBox(width: 6),
          Text(_ago(_t(v['last_seen'])), style: const TextStyle(color: kMuted, fontSize: 10.5)),
        ]),
        Text(formatEgp(value), style: const TextStyle(fontWeight: FontWeight.w900, color: Color(0xFFB03A00), fontSize: 15)),
        Text(itemsText.isEmpty ? '—' : itemsText, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 11.5)),
        Row(children: [
          if (!stopped)
            IconButton.filled(
              tooltip: sent ? 'ابعت عرض تاني' : 'ابعت عرض',
              visualDensity: VisualDensity.compact,
              style: IconButton.styleFrom(backgroundColor: kOrange, foregroundColor: Colors.white),
              iconSize: 17,
              onPressed: () async {
                await startVisitorOffer(context, sid: _t(v['id']), name: name, items: itemsText, total: value, hasPhone: phone.isNotEmpty);
                if (mounted) _load();
              },
              icon: const Icon(Icons.card_giftcard),
            ),
          if (!stopped && phone.isNotEmpty)
            IconButton.filled(
              tooltip: 'واتساب',
              visualDensity: VisualDensity.compact,
              style: IconButton.styleFrom(backgroundColor: const Color(0xFF128C4A), foregroundColor: Colors.white),
              iconSize: 17,
              onPressed: () => openAppLink(context, 'https://wa.me/2$phone?text=${Uri.encodeComponent(wa)}', external: true),
              icon: const Icon(Icons.chat_outlined),
            ),
          if (state.isNotEmpty) ...[
            const SizedBox(width: 6),
            Expanded(child: Text(state, maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 10.5, height: 1.3, fontWeight: FontWeight.w700, color: used ? kOk : (stopped ? kSale : const Color(0xFF1A56C4))))),
          ],
        ]),
            ]),
          ),
        ),
      ),
    );
  }
}
