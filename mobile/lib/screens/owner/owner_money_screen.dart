import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';

import '../../data/repository.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import 'order_detail_screen.dart';

const _months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

/// «حسابي مع تويست»: one month's delivered orders, the commission, the shop's net and what was recorded as paid.
class OwnerMoneyScreen extends StatefulWidget {
  const OwnerMoneyScreen({super.key});

  @override
  State<OwnerMoneyScreen> createState() => _OwnerMoneyScreenState();
}

class _OwnerMoneyScreenState extends State<OwnerMoneyScreen> {
  static DateTime _cairo() => DateTime.now().toUtc().add(const Duration(hours: 3));
  final DateTime _first = _cairo();
  int _back = 0;
  late Future<Map<String, dynamic>> _future = _load();

  DateTime get _month => DateTime.utc(_first.year, _first.month - _back);
  String get _key => '${_month.year}-${_month.month.toString().padLeft(2, '0')}';
  Future<Map<String, dynamic>> _load() => context.read<Repository>().ownerMoney(_key);

  void _go(int back) => setState(() {
        _back = back;
        _future = _load();
      });

  num _n(Object? v) => v is num ? v : 0;
  Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

  Future<void> _export() async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      final f = await context.read<Repository>().ownerExport('/owner/money/export', {'month': _key});
      await Share.shareXFiles([XFile.fromData(Uint8List.fromList(utf8.encode(f.csv)), mimeType: 'text/csv', name: f.name)]);
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: navyAppBar(title: 'حسابي مع تويست', subtitle: 'الطلبات اللي تويست وصّلتها واتسلّمت', actions: [
        IconButton(tooltip: 'ملف إكسل', onPressed: _export, icon: const Icon(Icons.ios_share_rounded)),
      ]),
      body: Column(children: [
        Container(
          color: Colors.white,
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
          child: Row(children: [
            TextButton(onPressed: _back >= 24 ? null : () => _go(_back + 1), child: const Text('اللي قبله')),
            Expanded(child: Text('${_months[_month.month - 1]} ${_month.year}', textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 16))),
            TextButton(onPressed: _back == 0 ? null : () => _go(_back - 1), child: const Text('اللي بعده')),
          ]),
        ),
        Expanded(
          child: FutureBuilder<Map<String, dynamic>>(
            future: _future,
            builder: (context, snap) {
              if (snap.connectionState != ConnectionState.done) return const LoadingView();
              if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: () => _go(_back));
              return _body(snap.requireData);
            },
          ),
        ),
      ]),
    );
  }

  Widget _line(String label, String value) => Padding(
        padding: const EdgeInsets.only(top: 6),
        child: Row(children: [
          Expanded(child: Text(label, style: const TextStyle(color: Color(0xFFC2CAD6), fontSize: 13))),
          Text(value, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700)),
        ]),
      );

  Widget _info(IconData icon, Color ink, String text) => Container(
        margin: const EdgeInsets.only(top: 8),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(icon, size: 20, color: ink),
          const SizedBox(width: 10),
          Expanded(child: Text(text, style: const TextStyle(color: kNavy, height: 1.6, fontSize: 13.5))),
        ]),
      );

  Widget _body(Map<String, dynamic> d) {
    final w = _m(d['twist']);
    final open = _m(d['open']);
    final items = (d['items'] is List ? d['items'] as List : const []).whereType<Map>().map(_m).toList();
    return ListView(
      padding: const EdgeInsets.fromLTRB(14, 14, 14, 40),
      children: [
        Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(borderRadius: BorderRadius.circular(22), gradient: const LinearGradient(colors: [Color(0xFF03244D), Color(0xFF0A3A75)], begin: Alignment.topRight, end: Alignment.bottomLeft)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('صافي المحل', style: TextStyle(color: Color(0xFFC2CAD6), fontSize: 13)),
            Text(formatEgp(_n(w['net'])), style: const TextStyle(color: Colors.white, fontSize: 30, fontWeight: FontWeight.w800)),
            const SizedBox(height: 6),
            _line('منتجات ${_n(w['orders'])} طلب بعد خصمك والمرتجع', formatEgp(_n(w['sales']))),
            _line('عمولة تويست', '- ${formatEgp(_n(w['commission']))}'),
          ]),
        ),
        if (_n(w['paid']) > 0) _info(Icons.check_circle_outline_rounded, kOk, '${formatEgp(_n(w['paid']))} متسجّل إنها اتدفعت لك.'),
        if (_n(w['unrecorded']) > 0) _info(Icons.schedule_rounded, kOrangeInk, '${formatEgp(_n(w['unrecorded']))} لسه متسجّلش دفعها. لو استلمتها كاش من المندوب، ابعت لتويست يسجّلها.'),
        if (_n(w['owedBack']) > 0) _info(Icons.undo_rounded, kSale, '${formatEgp(_n(w['owedBack']))} اتدفعت لك زيادة بسبب مرتجع، وهتتخصم.'),
        if (_n(open['orders']) > 0) _info(Icons.local_shipping_outlined, kNavy, 'في السكة: ${_n(open['orders'])} طلب بمنتجات ${formatEgp(_n(open['sales']))}، هيدخلوا الحساب لما يتسلّموا.'),
        for (final x in [('own', Icons.two_wheeler_rounded, 'وصّلتها بنفسك، والفلوس معاك'), ('pickup', Icons.storefront_outlined, 'استلام من المحل، اتدفعت عندك'), ('cashier', Icons.point_of_sale_rounded, 'الكاشير بعد المرتجع')])
          if (_n(_m(d[x.$1])['orders']) > 0) _info(x.$2, kNavy, '${formatEgp(_n(_m(d[x.$1])['sales']))} من ${_n(_m(d[x.$1])['orders'])} · ${x.$3}'),
        const SizedBox(height: 18),
        if (items.isEmpty)
          const Padding(padding: EdgeInsets.all(24), child: Center(child: Text('مفيش طلبات اتسلّمت مع تويست في الشهر ده', style: TextStyle(color: kMuted))))
        else ...[
          const Text('كل طلب', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kNavy)),
          const SizedBox(height: 8),
          Container(
            clipBehavior: Clip.antiAlias,
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
            child: Material(
              color: Colors.transparent,
              child: Column(children: [
                for (var i = 0; i < items.length; i++) ...[if (i > 0) const Divider(height: 1), _order(items[i])],
              ]),
            ),
          ),
          if (_n(d['count']) > items.length) Padding(padding: const EdgeInsets.all(8), child: Text('ظاهر آخر ${items.length} طلب. الباقي في ملف الإكسل.', style: const TextStyle(color: kMuted, fontSize: 12))),
        ],
      ],
    );
  }

  Widget _order(Map<String, dynamic> x) {
    final paid = x['paidAt'] != null;
    return InkWell(
      onTap: () => Navigator.of(context).push(MaterialPageRoute<bool>(builder: (_) => OrderDetailScreen(orderId: _n(x['id']).toInt()))),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
        child: Row(children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('${x['number']} · ${x['customer'] ?? ''}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
              Text('${formatEgp(_n(x['sales']))} ناقص ${formatEgp(_n(x['commission']))} (${_n(x['rate'])}%)', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 12)),
            ]),
          ),
          const SizedBox(width: 8),
          Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
            Text(formatEgp(_n(x['net'])), style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
            Text(paid ? 'اتسجّل دفعه' : 'متسجّلش', style: TextStyle(color: paid ? kOk : kMuted, fontSize: 11.5)),
          ]),
        ]),
      ),
    );
  }
}
