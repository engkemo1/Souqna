import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

/// Store analytics: sales, orders, visits, a sales chart, top products, cities and the order funnel.
class OwnerAnalyticsScreen extends StatefulWidget {
  const OwnerAnalyticsScreen({super.key});

  @override
  State<OwnerAnalyticsScreen> createState() => _OwnerAnalyticsScreenState();
}

class _OwnerAnalyticsScreenState extends State<OwnerAnalyticsScreen> {
  int _range = 30;
  late Future<Map<String, dynamic>> _future = _load();

  Future<Map<String, dynamic>> _load() => context.read<Repository>().ownerAnalytics(range: _range);

  void _set(int r) => setState(() {
        _range = r;
        _future = _load();
      });

  num _n(Object? v) => v is num ? v : 0;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'التحليلات'),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: () => _set(_range));
          final d = snap.requireData;
          final k = (d['kpis'] as Map?) ?? const {};
          num kv(String key) => _n((k[key] as Map?)?['value']);
          num kd(String key) => _n((k[key] as Map?)?['delta']);
          final series = ((d['series'] as List?) ?? const []).whereType<Map>().map((e) => _n(e['sales']).toDouble()).toList();
          final top = ((d['topProducts'] as List?) ?? const []).whereType<Map>().toList();
          final cities = ((d['byCity'] as List?) ?? const []).whereType<Map>().toList();
          final f = (d['funnel'] as Map?) ?? const {};
          final visits = _n(f['visits']).toInt(), views = _n(f['productViews']).toInt(), orders = _n(f['orders']).toInt();
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 14, 16, 40),
            children: [
              SegmentedButton<int>(
                segments: const [ButtonSegment(value: 7, label: Text('7 أيام')), ButtonSegment(value: 30, label: Text('30 يوم')), ButtonSegment(value: 90, label: Text('90 يوم'))],
                selected: {_range},
                onSelectionChanged: (s) => _set(s.first),
              ),
              const SizedBox(height: 14),
              Row(children: [
                Expanded(child: _kpi('المبيعات', formatEgp(kv('sales')), kd('sales'))),
                const SizedBox(width: 10),
                Expanded(child: _kpi('الطلبات', '${kv('orders').toInt()}', kd('orders'))),
              ]),
              const SizedBox(height: 10),
              Row(children: [
                Expanded(child: _kpi('متوسط الطلب', formatEgp(kv('aov')), kd('aov'))),
                const SizedBox(width: 10),
                Expanded(child: _kpi('الزيارات', '${kv('visits').toInt()}', kd('visits'))),
              ]),
              const SizedBox(height: 16),
              _card('المبيعات يوم بيوم', SizedBox(height: 120, width: double.infinity, child: CustomPaint(painter: _LinePainter(series)))),
              const SizedBox(height: 12),
              _card(
                'من الزيارة للطلب',
                Column(children: [
                  _bar('زيارات', visits, visits, kNavy),
                  _bar('شافوا منتج', views, visits, const Color(0xFF1A4F9C)),
                  _bar('طلبوا', orders, visits, kOrange),
                ]),
              ),
              if (top.isNotEmpty) ...[
                const SizedBox(height: 12),
                _card(
                  'الأكثر مبيعاً',
                  Column(children: [
                    for (var i = 0; i < top.length; i++)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 6),
                        child: Row(children: [
                          CircleAvatar(radius: 12, backgroundColor: kSurface, child: Text('${i + 1}', style: const TextStyle(fontSize: 12, color: kNavy, fontWeight: FontWeight.w800))),
                          const SizedBox(width: 10),
                          Expanded(child: Text(top[i]['name'] is Map ? ((top[i]['name'] as Map)['ar'] ?? '').toString() : '', maxLines: 1, overflow: TextOverflow.ellipsis)),
                          Text('${_n(top[i]['qty']).toInt()} قطعة', style: const TextStyle(color: kMuted, fontSize: 12)),
                          const SizedBox(width: 10),
                          Text(formatEgp(_n(top[i]['revenue'])), style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                        ]),
                      ),
                  ]),
                ),
              ],
              if (cities.isNotEmpty) ...[
                const SizedBox(height: 12),
                _card(
                  'أكتر المحافظات',
                  Column(children: [
                    for (final c in cities.take(6))
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 5),
                        child: Row(children: [
                          Expanded(child: Text('${c['city'] ?? '—'}')),
                          Text('${_n(c['orders']).toInt()} طلب', style: const TextStyle(color: kMuted, fontSize: 12)),
                          const SizedBox(width: 10),
                          Text(formatEgp(_n(c['sales'])), style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                        ]),
                      ),
                  ]),
                ),
              ],
            ],
          );
        },
      ),
    );
  }

  Widget _kpi(String label, String value, num delta) {
    final up = delta >= 0;
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(label, style: const TextStyle(color: kMuted, fontSize: 12.5)),
        const SizedBox(height: 4),
        FittedBox(fit: BoxFit.scaleDown, alignment: AlignmentDirectional.centerStart, child: Text(value, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900, color: kNavy))),
        const SizedBox(height: 2),
        Text('${up ? '▲' : '▼'} ${delta.abs()}٪ عن الفترة اللي قبلها', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: up ? kOk : kSale)),
      ]),
    );
  }

  Widget _card(String title, Widget child) => Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: kNavy)),
          const SizedBox(height: 12),
          child,
        ]),
      );

  Widget _bar(String label, int v, int max, Color color) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 5),
        child: Row(children: [
          SizedBox(width: 78, child: Text(label, style: const TextStyle(fontSize: 12.5, color: kMuted))),
          Expanded(
            child: ClipRRect(
              borderRadius: BorderRadius.circular(6),
              child: LinearProgressIndicator(value: max <= 0 ? 0 : (v / max).clamp(0.0, 1.0), minHeight: 12, color: color, backgroundColor: kSurface),
            ),
          ),
          SizedBox(width: 46, child: Text('$v', textAlign: TextAlign.end, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy))),
        ]),
      );
}

class _LinePainter extends CustomPainter {
  _LinePainter(this.v);
  final List<double> v;

  @override
  void paint(Canvas canvas, Size size) {
    if (v.length < 2) return;
    final maxV = v.reduce((a, b) => a > b ? a : b);
    final top = maxV <= 0 ? 1.0 : maxV;
    final path = Path();
    final fill = Path();
    for (var i = 0; i < v.length; i++) {
      final x = size.width * i / (v.length - 1);
      final y = size.height - (v[i] / top) * (size.height - 6) - 3;
      if (i == 0) {
        path.moveTo(x, y);
        fill.moveTo(x, size.height);
        fill.lineTo(x, y);
      } else {
        path.lineTo(x, y);
        fill.lineTo(x, y);
      }
    }
    fill.lineTo(size.width, size.height);
    fill.close();
    canvas.drawPath(fill, Paint()..color = kOrange.withValues(alpha: 0.14));
    canvas.drawPath(path, Paint()..color = kOrange..style = PaintingStyle.stroke..strokeWidth = 2.5..strokeJoin = StrokeJoin.round);
  }

  @override
  bool shouldRepaint(_LinePainter o) => o.v != v;
}
