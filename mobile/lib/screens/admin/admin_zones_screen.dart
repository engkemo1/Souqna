import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

int _num(String s) => int.tryParse(s.replaceAll(RegExp(r'[^0-9]'), '')) ?? 0;

class _Zone {
  _Zone(this.key, this.name, this.stores, String fee, String cost, String extra)
      : fee = TextEditingController(text: fee),
        cost = TextEditingController(text: cost),
        extra = TextEditingController(text: extra);

  final String key;
  final String name;
  final List<String> stores;
  final TextEditingController fee;
  final TextEditingController cost;
  final TextEditingController extra;
}

/// Pickup zones: delivery price per zone, courier cost, extra-stop surcharge and the multi-zone discount (web: «مناطق الاستلام والخصم»).
/// Nothing is saved until the admin presses «حفظ الكل».
class AdminZonesScreen extends StatefulWidget {
  const AdminZonesScreen({super.key});

  @override
  State<AdminZonesScreen> createState() => _AdminZonesScreenState();
}

class _AdminZonesScreenState extends State<AdminZonesScreen> {
  late Future<void> _future = _load();
  final List<_Zone> _zones = [];
  final Map<int, TextEditingController> _tiers = {2: TextEditingController(), 3: TextEditingController(), 4: TextEditingController()};
  final _extraStop = TextEditingController(text: '0');
  final _margin = TextEditingController(text: '0');
  int _fallback = 0;
  bool _saving = false;

  @override
  void dispose() {
    for (final z in _zones) {
      z.fee.dispose();
      z.cost.dispose();
      z.extra.dispose();
    }
    for (final c in _tiers.values) {
      c.dispose();
    }
    _extraStop.dispose();
    _margin.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final j = await context.read<AdminRepository>().adminCall('GET', '/delivery-zones');
    final d = j is Map ? Map<String, dynamic>.from(j) : <String, dynamic>{};
    for (final z in _zones) {
      z.fee.dispose();
      z.cost.dispose();
      z.extra.dispose();
    }
    _zones.clear();
    String s(Object? v) => (v is num && v != 0) ? '${v.round()}' : '';
    for (final z in (d['zones'] is List ? d['zones'] as List : []).whereType<Map>()) {
      final stores = (z['stores'] is List ? z['stores'] as List : []).whereType<Map>().map((x) => '${x['name'] ?? ''}').toList();
      _zones.add(_Zone('${z['key']}', '${z['name'] ?? ''}', stores, s(z['fee']), s(z['courierCost']), z['extraFee'] == null ? '' : '${(z['extraFee'] as num).round()}'));
    }
    final pol = d['policy'] is Map ? Map<String, dynamic>.from(d['policy'] as Map) : <String, dynamic>{};
    for (final c in _tiers.values) {
      c.text = '';
    }
    for (final t in (pol['tiers'] is List ? pol['tiers'] as List : []).whereType<Map>()) {
      final n = (t['zones'] as num?)?.toInt();
      if (n != null && _tiers.containsKey(n)) _tiers[n]!.text = '${t['percent']}';
    }
    _extraStop.text = '${pol['extraStopCost'] ?? 0}';
    _margin.text = '${pol['minMargin'] ?? 0}';
    _fallback = (d['fallbackFee'] as num?)?.toInt() ?? 0;
  }

  Future<void> _save() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('حفظ أسعار المناطق؟'),
        content: const Text('الأسعار دي بتتحسب منها تكلفة التوصيل على العملاء الجداد فورًا.'),
        actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')), FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('احفظ'))],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() => _saving = true);
    final tiers = <Map<String, num>>[
      for (final e in _tiers.entries)
        if (_num(e.value.text) > 0) {'zones': e.key, 'percent': _num(e.value.text)},
    ];
    try {
      await context.read<AdminRepository>().adminCall('PUT', '/delivery-zones', body: {
        'zones': [
          for (final z in _zones) {'key': z.key, 'name': z.name, 'fee': _num(z.fee.text), 'courierCost': _num(z.cost.text), 'extraFee': z.extra.text.trim().isEmpty ? null : _num(z.extra.text)},
        ],
        'policy': {'tiers': tiers, 'extraStopCost': _num(_extraStop.text), 'minMargin': _num(_margin.text)},
      });
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('اتحفظت أسعار المناطق')));
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Widget _field(TextEditingController c, String label, {String? hint, String suffix = 'ج.م'}) => TextField(
        controller: c,
        keyboardType: TextInputType.number,
        onChanged: (_) => setState(() {}),
        decoration: InputDecoration(labelText: label, hintText: hint, suffixText: suffix, isDense: true),
      );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'مناطق الاستلام والخصم'),
      body: FutureBuilder<void>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: () => setState(() { _future = _load(); }));
          return ListView(
            padding: const EdgeInsets.fromLTRB(12, 12, 12, 30),
            children: [
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(color: const Color(0xFFFFF8E6), borderRadius: BorderRadius.circular(14)),
                child: const Text('المحلات اللي في نفس المنطقة بتتحسب مرة واحدة. الخصم مش هينزّل سعر العميل عن تكلفة اللفة + أقل ربح، فلازم تدخل «تكلفة المندوب» لكل منطقة.', style: TextStyle(height: 1.6, fontSize: 13)),
              ),
              const SizedBox(height: 14),
              Text('أسعار مناطق الاستلام (${_zones.length})', style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 15)),
              const SizedBox(height: 8),
              if (_zones.isEmpty) const Padding(padding: EdgeInsets.all(20), child: Center(child: Text('مفيش محلات نشطة لسه.', style: TextStyle(color: kMuted)))),
              for (final z in _zones)
                Container(
                  margin: const EdgeInsets.only(bottom: 10),
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(z.name, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                    Text(z.stores.join(' · '), style: const TextStyle(color: kMuted, fontSize: 12)),
                    const SizedBox(height: 10),
                    Row(children: [
                      Expanded(child: _field(z.fee, 'سعر العميل', hint: '$_fallback')),
                      const SizedBox(width: 8),
                      Expanded(child: _field(z.cost, 'تكلفة المندوب')),
                    ]),
                    const SizedBox(height: 8),
                    _field(z.extra, 'إضافة لو طُلب مع محل تاني', hint: 'زي رسوم التوصيل'),
                    if (_num(z.cost.text) > 0)
                      Padding(
                        padding: const EdgeInsets.only(top: 8),
                        child: Builder(builder: (_) {
                          final fee = _num(z.fee.text) > 0 ? _num(z.fee.text) : _fallback;
                          final p = fee - _num(z.cost.text);
                          return Text('الربح: $p ج.م', style: TextStyle(fontWeight: FontWeight.w800, color: p < 0 ? kSale : kOk));
                        }),
                      ),
                  ]),
                ),
              const SizedBox(height: 10),
              const Text('خصم الطلب من أكتر من منطقة', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 15)),
              const SizedBox(height: 8),
              Row(children: [
                Expanded(child: _field(_tiers[2]!, 'منطقتين', suffix: '٪')),
                const SizedBox(width: 8),
                Expanded(child: _field(_tiers[3]!, '٣ مناطق', suffix: '٪')),
                const SizedBox(width: 8),
                Expanded(child: _field(_tiers[4]!, '٤ أو أكتر', suffix: '٪')),
              ]),
              const SizedBox(height: 10),
              Row(children: [
                Expanded(child: _field(_extraStop, 'تكلفة منطقة زيادة')),
                const SizedBox(width: 8),
                Expanded(child: _field(_margin, 'أقل ربح للفة')),
              ]),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: _saving ? null : _save,
                child: _saving ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : const Text('حفظ الكل'),
              ),
            ],
          );
        },
      ),
    );
  }
}
