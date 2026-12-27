import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/store_join.dart';
import 'admin_applications_screen.dart';
import 'admin_join_answer.dart';

String _t(Object? v) => v == null ? '' : v.toString();

/// Shops waiting for our answer: they cannot add anything until then. Only on the home while somebody is waiting.
class AdminJoinsCard extends StatefulWidget {
  const AdminJoinsCard({super.key});

  @override
  State<AdminJoinsCard> createState() => _AdminJoinsCardState();
}

class _AdminJoinsCardState extends State<AdminJoinsCard> {
  List<Map<String, dynamic>> _items = [];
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
      final d = await context.read<AdminRepository>().applications('pending');
      final list = d['items'];
      if (mounted) setState(() => _items = list is List ? list.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : []);
    } catch (_) {
      // An extra card: it simply stays hidden (no permission, no network).
    }
  }

  Future<void> _answer(Map<String, dynamic> a, bool approve) async {
    if (await answerJoin(context, a, approve: approve) && mounted) await _load();
  }

  Widget _item(Map<String, dynamic> a) => Container(
        width: 250,
        padding: const EdgeInsets.fromLTRB(12, 10, 12, 8),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text(_t(a['name']), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 13.5))),
            const SizedBox(width: 6),
            Text(agoText(a['appliedAt']), style: const TextStyle(color: kMuted, fontSize: 11)),
          ]),
          Text('${_t(a['owner'])} · ${_t(a['phone'])}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kNavy, fontSize: 12.5)),
          Text([_t(a['kind']), _t(a['address'])].where((e) => e.isNotEmpty).join(' · ').isEmpty ? 'من غير تفاصيل' : [_t(a['kind']), _t(a['address'])].where((e) => e.isNotEmpty).join(' · '), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 11.5)),
          const SizedBox(height: 8),
          Row(children: [
            FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 18)), onPressed: () => _answer(a, true), child: const Text('وافق')),
            const SizedBox(width: 4),
            TextButton(style: TextButton.styleFrom(foregroundColor: kSale), onPressed: () => _answer(a, false), child: const Text('محتاج تعديل')),
          ]),
        ]),
      );

  @override
  Widget build(BuildContext context) {
    if (_items.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: 14),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          const Icon(Icons.how_to_reg_rounded, size: 19, color: kOrangeInk),
          const SizedBox(width: 6),
          Expanded(child: Text('محلات مستنية موافقتك (${_items.length})', style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 15))),
          TextButton(onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const AdminApplicationsScreen())).then((_) => _load()), child: const Text('كل الطلبات')),
        ]),
        const Text('مش بيقدروا يضيفوا حاجة غير لما توافق', style: TextStyle(color: kMuted, fontSize: 12)),
        const SizedBox(height: 8),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            for (final a in _items.take(12)) Padding(padding: const EdgeInsetsDirectional.only(end: 10), child: _item(a)),
          ]),
        ),
      ]),
    );
  }
}
