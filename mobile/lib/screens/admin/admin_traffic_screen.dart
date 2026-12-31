import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

/// Visits in plain words: how many came today, this week, where from, and which shops went quiet.
class AdminTrafficScreen extends StatefulWidget {
  const AdminTrafficScreen({super.key});

  @override
  State<AdminTrafficScreen> createState() => _AdminTrafficScreenState();
}

class _AdminTrafficScreenState extends State<AdminTrafficScreen> {
  late Future<Map<String, dynamic>> _future = context.read<AdminRepository>().traffic();

  Future<void> _refresh() async {
    final next = context.read<AdminRepository>().traffic();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  num _n(Object? v) => v is num ? v : 0;
  List<Map> _l(Object? v) => v is List ? v.whereType<Map>().toList() : <Map>[];

  static const _sourceNames = {
    'direct': 'مباشر',
    'google': 'جوجل',
    'facebook': 'فيسبوك',
    'instagram': 'إنستجرام',
    'tiktok': 'تيك توك',
    'whatsapp': 'واتساب',
    'other': 'غير ذلك',
  };

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'الزيارات'),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
          final d = snap.requireData;
          final cards = (d['cards'] as Map?) ?? const {};
          Map c(String k) => (cards[k] as Map?) ?? const {};
          final today = c('today');
          final week = c('week');
          final delta = _n(today['delta']);
          final daily = _l(d['daily']).map((e) => _n(e['visits']).toDouble()).toList();
          final sources = _l(d['sources']);
          final maxSrc = sources.isEmpty ? 1 : sources.map((e) => _n(e['visits'])).reduce((a, b) => a > b ? a : b);
          final quiet = _l(d['quiet']);
          final stores = _l(d['stores']).take(8).toList();
          return RefreshIndicator(
            onRefresh: _refresh,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(16, 14, 16, 40),
              children: [
                Container(
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(borderRadius: BorderRadius.circular(22), gradient: const LinearGradient(colors: [Color(0xFF0A3A75), kNavy])),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    const Text('النهاردة دخل الموقع', style: TextStyle(color: Color(0xFFC2CAD6))),
                    Text('${_n(today['visits']).toInt()} زيارة', style: const TextStyle(color: Colors.white, fontSize: 30, fontWeight: FontWeight.w900)),
                    const SizedBox(height: 4),
                    Text('${_n(today['uniques']).toInt()} شخص مختلف · ${delta >= 0 ? 'أحسن' : 'أقل'} من إمبارح بـ ${delta.abs()}٪', style: const TextStyle(color: Colors.white, fontSize: 13)),
                  ]),
                ),
                const SizedBox(height: 10),
                Row(children: [
                  Expanded(child: _mini('آخر 7 أيام', '${_n(week['visits']).toInt()}')),
                  const SizedBox(width: 10),
                  Expanded(child: _mini('إمبارح', '${_n(c('yesterday')['visits']).toInt()}')),
                  const SizedBox(width: 10),
                  Expanded(child: _mini('من الأول', '${_n(c('total')['visits']).toInt()}')),
                ]),
                const SizedBox(height: 14),
                _box('آخر 14 يوم', SizedBox(height: 110, width: double.infinity, child: CustomPaint(painter: _Line(daily)))),
                if (sources.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  _box(
                    'جايين منين',
                    Column(children: [
                      for (final s in sources.take(6))
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 5),
                          child: Row(children: [
                            SizedBox(width: 74, child: Text(_sourceNames['${s['source']}'] ?? '${s['source']}', style: const TextStyle(fontSize: 13))),
                            Expanded(child: ClipRRect(borderRadius: BorderRadius.circular(6), child: LinearProgressIndicator(value: maxSrc == 0 ? 0 : _n(s['visits']) / maxSrc, minHeight: 12, color: kOrange, backgroundColor: kSurface))),
                            SizedBox(width: 50, child: Text('${_n(s['visits']).toInt()}', textAlign: TextAlign.end, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy))),
                          ]),
                        ),
                    ]),
                  ),
                ],
                if (quiet.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(color: const Color(0xFFFFF4EC), borderRadius: BorderRadius.circular(18), border: Border.all(color: const Color(0xFFFFD3B5))),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      const Text('محلات زياراتها واقفة', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
                      const SizedBox(height: 6),
                      for (final s in quiet.take(8)) Text('• ${s['name']} ${s['reason'] == 'none' ? '(ولا زيارة الأسبوع ده)' : '(نزلت من ${s['prevWeek']} لـ ${s['week']})'}', style: const TextStyle(height: 1.7)),
                    ]),
                  ),
                ],
                if (stores.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  _box(
                    'أكتر المحلات زيارة (الأسبوع)',
                    Column(children: [
                      for (final s in stores)
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 5),
                          child: Row(children: [
                            Expanded(child: Text('${s['name']}', maxLines: 1, overflow: TextOverflow.ellipsis)),
                            Text('${_n(s['orders']).toInt()} طلب', style: const TextStyle(color: kMuted, fontSize: 12)),
                            const SizedBox(width: 10),
                            Text('${_n(s['week']).toInt()}', style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                          ]),
                        ),
                    ]),
                  ),
                ],
              ],
            ),
          );
        },
      ),
    );
  }

  Widget _mini(String l, String v) => Container(
        padding: const EdgeInsets.symmetric(vertical: 12),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
        child: Column(children: [
          Text(v, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: kNavy)),
          Text(l, style: const TextStyle(color: kMuted, fontSize: 11.5)),
        ]),
      );

  Widget _box(String title, Widget child) => Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: kNavy)),
          const SizedBox(height: 12),
          child,
        ]),
      );
}

class _Line extends CustomPainter {
  _Line(this.v);
  final List<double> v;

  @override
  void paint(Canvas canvas, Size size) {
    if (v.length < 2) return;
    final top = v.reduce((a, b) => a > b ? a : b);
    final m = top <= 0 ? 1.0 : top;
    final path = Path();
    final fill = Path()..moveTo(0, size.height);
    for (var i = 0; i < v.length; i++) {
      final x = size.width * i / (v.length - 1);
      final y = size.height - (v[i] / m) * (size.height - 6) - 3;
      i == 0 ? path.moveTo(x, y) : path.lineTo(x, y);
      fill.lineTo(x, y);
    }
    fill
      ..lineTo(size.width, size.height)
      ..close();
    canvas.drawPath(fill, Paint()..color = kOrange.withValues(alpha: 0.14));
    canvas.drawPath(path, Paint()..color = kOrange..style = PaintingStyle.stroke..strokeWidth = 2.5);
  }

  @override
  bool shouldRepaint(_Line o) => o.v != v;
}
