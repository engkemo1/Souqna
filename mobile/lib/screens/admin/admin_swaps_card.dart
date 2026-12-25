import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/format.dart';
import '../../widgets/order_item_photo.dart';

num _n(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);
String _t(Object? v) => v == null ? '' : v.toString();

/// «قطع خلصت»: customers who still have to choose a replacement. Only on the home while somebody is waiting.
class AdminSwapsCard extends StatefulWidget {
  const AdminSwapsCard({super.key});

  @override
  State<AdminSwapsCard> createState() => _AdminSwapsCardState();
}

class _AdminSwapsCardState extends State<AdminSwapsCard> {
  Map<String, dynamic>? _data;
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
      final d = await context.read<AdminRepository>().waitingSwaps();
      if (mounted) setState(() => _data = d);
    } catch (_) {
      // An extra card: it simply stays hidden (older server, no permission, no network).
    }
  }

  Widget _item(Map<String, dynamic> x) {
    final link = 'https://twistegy.com/track/${_t(x['track_token'])}';
    final text = 'أهلاً ${_t(x['customer_name']).split(' ').first} 👋 معاك Twist. للأسف «${_t(x['name_ar'])}» في طلبك ${_t(x['number'])} خلصت من المحل.\nاختار بديل بنفس مقاسك أو كمّل من غيرها من هنا: $link';
    return Container(
      width: 220,
      padding: const EdgeInsets.fromLTRB(12, 10, 12, 6),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(_t(x['customer_name']), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 13.5)),
        Text([_t(x['name_ar']), _t(x['size'])].where((e) => e.isNotEmpty).join(' · '), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kNavy, fontSize: 12.5)),
        Text('${_t(x['store_name'])} · ${formatEgp(_n(x['total']))}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 11.5)),
        Row(children: [
          IconButton.filled(
            tooltip: 'ابعت اللينك واتساب',
            visualDensity: VisualDensity.compact,
            style: IconButton.styleFrom(backgroundColor: const Color(0xFF128C4A), foregroundColor: Colors.white),
            iconSize: 17,
            onPressed: () => openAppLink(context, '${whatsappLink(_t(x['phone']))}?text=${Uri.encodeComponent(text)}', external: true),
            icon: const Icon(Icons.chat_outlined),
          ),
          IconButton.outlined(
            tooltip: 'افتح صفحة العميل واختار معاه بالتليفون',
            visualDensity: VisualDensity.compact,
            iconSize: 17,
            onPressed: () => openAppLink(context, link, external: true),
            icon: const Icon(Icons.open_in_new_rounded),
          ),
          Expanded(child: Text('#${_t(x['number'])}', textAlign: TextAlign.end, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 11.5))),
        ]),
      ]),
    );
  }

  @override
  Widget build(BuildContext context) {
    final d = _data;
    final items = (d?['items'] as List? ?? const []).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
    if (d == null || items.isEmpty) return const SizedBox.shrink();
    final stats = d['stats'] is Map ? Map<String, dynamic>.from(d['stats'] as Map) : const <String, dynamic>{};
    final saved = _n(stats['savedOrders']).toInt();
    return Container(
      margin: const EdgeInsets.only(top: 14),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20), border: Border.all(color: kLine)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          const Icon(Icons.swap_horiz_rounded, color: kOrangeInk),
          const SizedBox(width: 8),
          Expanded(child: Text('قطع خلصت ومستنية العميل (${items.length})', style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 15.5))),
        ]),
        Text(
          saved > 0 ? 'آخر ${_n(stats['days']).toInt()} يوم أنقذنا $saved طلب بقيمة ${formatEgp(_n(stats['savedValue']))}' : 'ابعت اللينك للعميل واتساب لو ماردّش',
          style: const TextStyle(color: kMuted, fontSize: 12.5),
        ),
        const SizedBox(height: 8),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(children: [for (final x in items) Padding(padding: const EdgeInsetsDirectional.only(end: 10), child: _item(x))]),
        ),
      ]),
    );
  }
}
