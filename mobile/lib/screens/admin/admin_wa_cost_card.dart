import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';

num _n(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);

const _cat = {
  'marketing': 'تسويقية (Marketing)',
  'utility': 'تحديثات وتنبيهات (Utility)',
  'authentication': 'رموز تحقق',
  'service': 'محادثات رد (مجانية)',
  'unknown': 'Meta لسه مصنفتهاش',
};

/// «تكلفة رسايل واتساب»: counts come from Meta's delivery receipts, the cost is count × the per-message price typed here.
class AdminWaCostCard extends StatefulWidget {
  const AdminWaCostCard({super.key});

  @override
  State<AdminWaCostCard> createState() => _AdminWaCostCardState();
}

class _AdminWaCostCardState extends State<AdminWaCostCard> {
  int _days = 30;
  late Future<Map<String, dynamic>> _future = _load();

  Future<Map<String, dynamic>> _load() => context.read<AdminRepository>().waUsage(_days);

  Future<void> _rates(Map<String, dynamic> rates) async {
    final c = {for (final k in const ['marketing', 'utility', 'authentication', 'fx']) k: TextEditingController(text: _n(rates[k]) > 0 ? '${rates[k]}' : '')};
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('أسعار الرسايل'),
        content: SingleChildScrollView(
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const Text('سعر الرسالة الواحدة بالدولار من فاتورة Meta أو قائمة أسعارها (بتتغير)، وسعر الدولار بالجنيه.', style: TextStyle(fontSize: 12.5, color: kMuted, height: 1.5)),
            for (final e in const [('marketing', 'تسويقية \$'), ('utility', 'تحديثات \$'), ('authentication', 'تحقق \$'), ('fx', 'جنيه لكل دولار')])
              Padding(padding: const EdgeInsets.only(top: 8), child: TextField(controller: c[e.$1], keyboardType: const TextInputType.numberWithOptions(decimal: true), decoration: InputDecoration(labelText: e.$2, isDense: true))),
          ]),
        ),
        actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')), FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('احفظ'))],
      ),
    );
    if (ok != true || !mounted) return;
    final body = <String, dynamic>{};
    c.forEach((k, v) {
      final x = double.tryParse(v.text.trim());
      if (x != null && x >= 0) body[k] = x;
    });
    try {
      await context.read<AdminRepository>().waSaveRates(body, days: _days);
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
    if (mounted) setState(() { _future = _load(); });
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<Map<String, dynamic>>(
      future: _future,
      builder: (context, snap) {
        final d = snap.data;
        if (d == null) return const SizedBox.shrink();
        final rates = Map<String, dynamic>.from(d['rates'] as Map? ?? const {});
        final totals = Map<String, dynamic>.from(d['totals'] as Map? ?? const {});
        final rows = (d['byCategory'] as List? ?? const []).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
        final noRates = ['marketing', 'utility', 'authentication', 'fx'].every((k) => _n(rates[k]) == 0);
        return Container(
          margin: const EdgeInsets.only(top: 14),
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20), border: Border.all(color: kLine)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              const Icon(Icons.chat_outlined, color: Color(0xFF128C4A)),
              const SizedBox(width: 8),
              const Expanded(child: Text('تكلفة رسايل واتساب', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 15.5))),
              TextButton(
                onPressed: () => setState(() {
                  _days = _days == 30 ? 7 : 30;
                  _future = _load();
                }),
                child: Text(_days == 30 ? '7 أيام' : '30 يوم'),
              ),
              IconButton(onPressed: () => _rates(rates), icon: const Icon(Icons.tune), tooltip: 'ضبط الأسعار'),
            ]),
            Text('آخر $_days يوم · ${_n(totals['messages']).toInt()} رسالة، المحاسَب عليها ${_n(totals['billable']).toInt()}', style: const TextStyle(color: kMuted, fontSize: 12.5)),
            const SizedBox(height: 8),
            if (noRates)
              const Text('اكتب سعر الرسالة من فاتورة Meta (زرار الضبط) عشان التكلفة تظهر بالدولار والجنيه.', style: TextStyle(fontSize: 12.5, color: Color(0xFFB03A00), height: 1.5))
            else
              Row(children: [
                Text('\$${_n(totals['usd']).toStringAsFixed(2)}', style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w900, color: kNavy)),
                if (totals['egp'] != null) ...[const SizedBox(width: 16), Text(formatEgp(_n(totals['egp'])), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900, color: kOk))],
              ]),
            for (final r in rows)
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Row(children: [
                  Expanded(child: Text(_cat[r['category']] ?? '${r['category']}', style: const TextStyle(fontSize: 13))),
                  Text('${_n(r['billable']).toInt()} من ${_n(r['total']).toInt()}${_n(r['failed']) > 0 ? ' · ${_n(r['failed']).toInt()} فشلت' : ''}', style: const TextStyle(fontSize: 12.5, color: kMuted)),
                ]),
              ),
            if (rows.isEmpty) const Text('لسه مفيش رسايل اتسجلت.', style: TextStyle(fontSize: 12.5, color: kMuted)),
          ]),
        );
      },
    );
  }
}
