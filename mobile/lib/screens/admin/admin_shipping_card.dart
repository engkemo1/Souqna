import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/egypt_areas.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';

String _t(Object? v) => v == null ? '' : v.toString();
num _n(Object? v) => v is num ? v : (num.tryParse(_t(v)) ?? 0);

int? _number(String v) {
  const ar = '٠١٢٣٤٥٦٧٨٩';
  final latin = v.split('').map((c) => ar.contains(c) ? '${ar.indexOf(c)}' : c).join();
  return int.tryParse(latin.replaceAll(RegExp(r'[^0-9]'), ''));
}

Duration _waited(String at) {
  final d = DateTime.tryParse('${at.replaceFirst(' ', 'T').replaceAll('Z', '')}Z');
  return d == null ? Duration.zero : DateTime.now().toUtc().difference(d);
}

/// Home card «مستنيين سعر الشحن»: shoppers who were promised a call with the delivery price. Hidden while nobody waits.
class AdminShippingCard extends StatefulWidget {
  const AdminShippingCard({super.key});

  @override
  State<AdminShippingCard> createState() => _AdminShippingCardState();
}

class _AdminShippingCardState extends State<AdminShippingCard> {
  List<Map<String, dynamic>> _items = const [];
  num _total = 0;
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
    try {
      final d = await context.read<AdminRepository>().adminCall('GET', '/orders/waiting-shipping');
      if (!mounted || d is! Map) return;
      final items = d['items'];
      setState(() {
        _total = _n(d['total']);
        _items = items is List ? items.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : const [];
      });
    } catch (_) {
      // an older server, or a team member without access to orders: the card stays hidden
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_items.isEmpty) return const SizedBox.shrink();
    return Container(
      margin: const EdgeInsets.only(top: 14),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20), border: Border.all(color: kOrange)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(Icons.local_shipping_outlined, color: kNavy),
              const SizedBox(width: 8),
              Expanded(child: Text('مستنيين سعر الشحن (${_total.toInt()})', style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 15.5))),
            ],
          ),
          const Text('وعدناهم نكلمهم بالسعر، وكل ما تتأخر يغيّروا رأيهم.', style: TextStyle(color: kMuted, fontSize: 12.5, height: 1.6)),
          for (final o in _items.take(5)) _WaitingOrder(key: ValueKey(o['id']), order: o, onDone: _load),
        ],
      ),
    );
  }
}

class _WaitingOrder extends StatefulWidget {
  const _WaitingOrder({super.key, required this.order, required this.onDone});

  final Map<String, dynamic> order;
  final Future<void> Function() onDone;

  @override
  State<_WaitingOrder> createState() => _WaitingOrderState();
}

class _WaitingOrderState extends State<_WaitingOrder> {
  late final _fee = TextEditingController(text: _t(widget.order['lastFee']));
  bool _busy = false;

  Map<String, dynamic> get o => widget.order;
  String get _place => {_t(o['city']), govName(_t(o['governorate']))}.where((e) => e.isNotEmpty).join('، ');

  @override
  void dispose() {
    _fee.dispose();
    super.dispose();
  }

  String get _wa {
    final fee = _number(_fee.text);
    final items = _n(o['items_total']);
    final price = fee == null
        ? 'بنوصّل لحد $_place، وعاوزين نتفق معاك على الشحن.'
        : fee == 0
            ? 'الشحن لحد $_place مجاني، والإجمالي عند الاستلام ${formatEgp(items)}.'
            : 'الشحن لحد $_place: ${formatEgp(fee)}، والإجمالي عند الاستلام ${formatEgp(items + fee)}.';
    final text = 'أهلاً ${_t(o['customer_name']).trim().split(' ').first}، معاك Twist بخصوص طلبك ${_t(o['number'])} (${_t(o['pieces'])}).\n$price\nنبعتهولك؟ ولو مش مناسب ليك نلغيه من غير أي مصاريف.';
    var d = _t(o['phone']).replaceAll(RegExp(r'[^0-9]'), '');
    if (d.startsWith('0')) d = '20${d.substring(1)}';
    return 'https://wa.me/$d?text=${Uri.encodeComponent(text)}';
  }

  Future<void> _run(String method, String path, Object body, String done) async {
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = true);
    try {
      await context.read<AdminRepository>().adminCall(method, '/orders/${o['id']}/$path', body: body);
      messenger.showSnackBar(SnackBar(content: Text(done)));
      await widget.onDone();
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _agreed() {
    final fee = _number(_fee.text);
    if (fee == null || fee > 5000) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('اكتب سعر الشحن اللي اتفقتوا عليه')));
      return;
    }
    _run('PATCH', 'shipping', {'fee': fee}, 'اتسجّل السعر، والطلب يكمّل');
  }

  Future<void> _refused() async {
    final sure = await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: const Text('السعر مش مناسب له؟'),
        content: const Text('الطلب هيتلغي كله من غير مصاريف، ومش هيرجع.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialog, false), child: const Text('رجوع')),
          TextButton(onPressed: () => Navigator.pop(dialog, true), child: const Text('الغي الطلب', style: TextStyle(color: kSale))),
        ],
      ),
    );
    if (sure == true && mounted) await _run('POST', 'shipping-refused', <String, dynamic>{}, 'اتلغى من غير مصاريف');
  }

  @override
  Widget build(BuildContext context) {
    final wait = _waited(_t(o['created_at']));
    final late = wait.inHours >= 3;
    final since = wait.inMinutes < 60 ? '${wait.inMinutes} دقيقة' : (wait.inHours < 48 ? '${wait.inHours} ساعة' : '${wait.inDays} يوم');
    return Container(
      margin: const EdgeInsets.only(top: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: kBg, borderRadius: BorderRadius.circular(14), border: Border.all(color: late ? kOrange : kLine)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(child: Text('${_t(o['customer_name'])} · $_place', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy))),
              const SizedBox(width: 8),
              Text(formatEgp(_n(o['items_total'])), style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
            ],
          ),
          Text(_t(o['pieces']), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 12.5)),
          Text('#${_t(o['number'])} · مستني من $since', style: TextStyle(color: late ? kOrangeInk : kMuted, fontSize: 12.5, fontWeight: late ? FontWeight.w700 : FontWeight.w400)),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(child: TextField(controller: _fee, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'سعر الشحن (ج.م)', isDense: true))),
              IconButton(tooltip: 'كلّمه', onPressed: () => openAppLink(context, 'tel:${_t(o['phone'])}', external: true), icon: const Icon(Icons.phone_outlined, color: kNavy)),
              IconButton(tooltip: 'ابعت السعر واتساب', onPressed: () => openAppLink(context, _wa, external: true), icon: const Icon(Icons.chat_outlined, color: Color(0xFF128C4A))),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(child: FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: _busy ? null : _agreed, child: const Text('العميل وافق'))),
              const SizedBox(width: 8),
              TextButton(onPressed: _busy ? null : _refused, child: const Text('مش مناسب له')),
            ],
          ),
        ],
      ),
    );
  }
}
