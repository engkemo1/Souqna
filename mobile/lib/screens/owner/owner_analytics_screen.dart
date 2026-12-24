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

  Map<String, dynamic>? _last;

  num _n(Object? v) => v is num ? v : 0;

  String _csv(List<List<Object?>> rows) => rows.map((r) => r.map((c) => '"${'$c'.replaceAll('"', '""')}"').join(',')).join('\n');

  /// Excel-friendly CSV (with BOM so Arabic opens right): daily sales, top products, categories and cities.
  Future<void> _export() async {
    final d = _last;
    if (d == null) return;
    List<Map> l(String k) => ((d[k] as List?) ?? const []).whereType<Map>().toList();
    String nm(Map m) => m['name'] is Map ? '${(m['name'] as Map)['ar'] ?? ''}' : '${m['name'] ?? ''}';
    final rows = <List<Object?>>[
      ['تقرير آخر $_range يوم'],
      [],
      ['اليوم', 'الطلبات', 'المبيعات', 'الزيارات'],
      for (final x in l('series')) [x['day'] ?? x['date'], x['orders'], x['sales'], x['visits']],
      [],
      ['الأكتر مبيعًا', 'القطع', 'الإيراد'],
      for (final x in l('topProducts')) [nm(x), x['qty'], x['revenue']],
      [],
      ['القسم', 'القطع', 'الإيراد'],
      for (final x in l('byCategory')) [nm(x), x['qty'], x['revenue']],
      [],
      ['المحافظة', 'الطلبات', 'المبيعات'],
      for (final x in l('byCity')) [x['city'], x['orders'], x['sales']],
    ];
    final bytes = Uint8List.fromList([0xEF, 0xBB, 0xBF, ...utf8.encode(_csv(rows))]);
    await Share.shareXFiles([XFile.fromData(bytes, mimeType: 'text/csv', name: 'twist-report-$_range-days.csv')], text: 'تقرير المبيعات آخر $_range يوم');
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'التحليلات', actions: [IconButton(tooltip: 'تصدير التقرير', onPressed: _export, icon: const Icon(Icons.ios_share_rounded))]),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: () => _set(_range));
          final d = snap.requireData;
          _last = d;
          final k = (d['kpis'] as Map?) ?? const {};
          num kv(String key) => _n((k[key] as Map?)?['value']);
          num kd(String key) => _n((k[key] as Map?)?['delta']);
          final series = ((d['series'] as List?) ?? const []).whereType<Map>().map((e) => _n(e['sales']).toDouble()).toList();
          final top = ((d['topProducts'] as List?) ?? const []).whereType<Map>().toList();
          final cities = ((d['byCity'] as List?) ?? const []).whereType<Map>().toList();
          final f = (d['funnel'] as Map?) ?? const {};
          final traffic = d['traffic'] is Map ? Map<String, dynamic>.from(d['traffic'] as Map) : <String, dynamic>{};
          final topPages = (traffic['topPages'] is List ? traffic['topPages'] as List : const []).whereType<Map>().toList();
          final pageViews = (traffic['pageViewSeries'] is List ? traffic['pageViewSeries'] as List : const []).whereType<Map>().map((e) => _n(e['views']).toDouble()).toList();
          final cats = ((d['byCategory'] as List?) ?? const []).whereType<Map>().toList();
          final hours = ((d['byHour'] as List?) ?? const []).whereType<Map>().toList();
          final days = ((d['byWeekday'] as List?) ?? const []).whereType<Map>().toList();
          Map? peak;
          for (final h in hours) {
            if (peak == null || _n(h['orders']) > _n(peak['orders'])) peak = h;
          }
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
              const SizedBox(height: 10),
              Row(children: [
                Expanded(child: _kpi('نسبة الشراء', '${(kv('conversion') * 10).round() / 10}%', kd('conversion'))),
                const SizedBox(width: 10),
                Expanded(child: _plain('عملاء رجعوا يشتروا', '${kv('repeatRate').round()}%')),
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
              if (traffic.isNotEmpty) ...[
                const SizedBox(height: 12),
                _card(
                  'زيارات صفحات المحل',
                  Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(color: kBg, borderRadius: BorderRadius.circular(14)),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text('${_n(traffic['pageViews']).toInt()}', style: const TextStyle(fontSize: 30, fontWeight: FontWeight.w900, color: kOrange)),
                        Text('مشاهدة في آخر $_range يوم · ${_n(traffic['pageViewsDelta']) >= 0 ? '▲' : '▼'} ${_n(traffic['pageViewsDelta']).abs()}٪ عن الفترة اللي قبلها', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: _n(traffic['pageViewsDelta']) >= 0 ? kOk : kSale)),
                      ]),
                    ),
                    const SizedBox(height: 10),
                    SizedBox(height: 70, width: double.infinity, child: CustomPaint(painter: _MiniBars(pageViews, kNavy))),
                    if (topPages.isNotEmpty) const Divider(height: 22),
                    for (var i = 0; i < topPages.take(6).length; i++)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 5),
                        child: Row(children: [
                          CircleAvatar(radius: 12, backgroundColor: kSurface, child: Text('${i + 1}', style: const TextStyle(fontSize: 12, color: kNavy, fontWeight: FontWeight.w800))),
                          const SizedBox(width: 10),
                          Expanded(child: Text(_pageTitle(topPages[i]), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700))),
                          Text('${_n(topPages[i]['views']).toInt()} زيارة', style: const TextStyle(color: kMuted, fontSize: 12)),
                          const SizedBox(width: 8),
                          Text('${(_n(topPages[i]['views']) / (_n(traffic['pageViews']) <= 0 ? 1 : _n(traffic['pageViews'])) * 100).round()}%', style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                        ]),
                      ),
                  ]),
                ),
              ],
              if (cats.isNotEmpty) ...[
                const SizedBox(height: 12),
                _card('المبيعات حسب القسم', Column(children: [for (final c in cats.take(8)) _bar(_catName(c), _n(c['revenue']).toInt(), _n(cats.first['revenue']).toInt(), kOrange, suffix: formatEgp(_n(c['revenue'])))])),
              ],
              if (hours.any((h) => _n(h['orders']) > 0)) ...[
                const SizedBox(height: 12),
                _card(
                  'الطلبات حسب الساعة${peak == null ? '' : ' · الذروة ${_hour(peak)}'}',
                  Column(children: [
                    SizedBox(height: 90, width: double.infinity, child: CustomPaint(painter: _MiniBars([for (final h in hours) _n(h['orders']).toDouble()], kNavy))),
                    const SizedBox(height: 4),
                    const Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [Text('12ص', style: TextStyle(fontSize: 10.5, color: kMuted)), Text('6ص', style: TextStyle(fontSize: 10.5, color: kMuted)), Text('12م', style: TextStyle(fontSize: 10.5, color: kMuted)), Text('6م', style: TextStyle(fontSize: 10.5, color: kMuted)), Text('11م', style: TextStyle(fontSize: 10.5, color: kMuted))]),
                  ]),
                ),
              ],
              if (days.any((x) => _n(x['orders']) > 0)) ...[
                const SizedBox(height: 12),
                _card('الطلبات حسب اليوم', Column(children: [for (final x in days) _bar(_weekdays[_n(x['wd']).toInt() % 7], _n(x['orders']).toInt(), days.map((e) => _n(e['orders']).toInt()).reduce((a, b) => a > b ? a : b), kOrange)])),
              ],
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

  static const _weekdays = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];

  String _hour(Map h) {
    final x = _n(h['hour']).toInt();
    final h12 = x % 12 == 0 ? 12 : x % 12;
    return '$h12 ${x < 12 ? 'ص' : 'م'}';
  }

  String _catName(Map c) => c['name'] is Map ? '${(c['name'] as Map)['ar'] ?? ''}' : '${c['name_ar'] ?? ''}';

  String _pageTitle(Map row) {
    final type = '${row['type']}';
    if (type == 'store') return 'صفحة المحل';
    if (type == 'catalog') return 'كل المنتجات';
    final seg = '${row['path']}'.split('/').where((e) => e.isNotEmpty).toList();
    return Uri.decodeComponent(seg.isEmpty ? '/' : seg.last);
  }

  Widget _plain(String label, String value) => Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(label, style: const TextStyle(color: kMuted, fontSize: 12.5)),
          const SizedBox(height: 4),
          Text(value, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900, color: kNavy)),
          const SizedBox(height: 2),
          const Text(' ', style: TextStyle(fontSize: 11.5)),
        ]),
      );

  Widget _bar(String label, int v, int max, Color color, {String? suffix}) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 5),
        child: Row(children: [
          SizedBox(width: 78, child: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, color: kMuted))),
          Expanded(
            child: ClipRRect(
              borderRadius: BorderRadius.circular(6),
              child: LinearProgressIndicator(value: max <= 0 ? 0 : (v / max).clamp(0.0, 1.0), minHeight: 12, color: color, backgroundColor: kSurface),
            ),
          ),
          SizedBox(width: suffix == null ? 46 : 84, child: Text(suffix ?? '$v', textAlign: TextAlign.end, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 12.5))),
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

class _MiniBars extends CustomPainter {
  _MiniBars(this.v, this.color);
  final List<double> v;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    if (v.isEmpty) return;
    final top = v.reduce((a, b) => a > b ? a : b);
    final max = top <= 0 ? 1.0 : top;
    final slot = size.width / v.length;
    final w = (slot * .66).clamp(2.0, 14.0);
    final paint = Paint()..color = color;
    for (var i = 0; i < v.length; i++) {
      final h = v[i] <= 0 ? 2.0 : (v[i] / max) * size.height;
      canvas.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(i * slot + (slot - w) / 2, size.height - h, w, h), const Radius.circular(2)), paint..color = v[i] <= 0 ? kLine : color);
    }
  }

  @override
  bool shouldRepaint(covariant _MiniBars old) => old.v != v;
}
