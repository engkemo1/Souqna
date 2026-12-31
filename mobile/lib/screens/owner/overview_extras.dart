import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../models/media.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/net_image.dart';
import 'edit_product_screen.dart';

String _s(Object? v) => v == null ? '' : '$v';
num _n(Object? v) => v is num ? v : (num.tryParse(_s(v)) ?? 0);
Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List<Map<String, dynamic>> _l(Object? v) => (v is List ? v : const []).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();

/// 7 / 30 / 90 days switch.
class RangeBar extends StatelessWidget {
  const RangeBar({super.key, required this.value, required this.onChanged});
  final int value;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) => Row(children: [
        for (final r in const [7, 30, 90])
          Padding(
            padding: const EdgeInsets.only(left: 8),
            child: ChoiceChip(label: Text('آخر $r يوم'), selected: value == r, onSelected: (_) => onChanged(r)),
          ),
      ]);
}

/// The six numbers the web dashboard shows, each with its change against the previous period.
class KpiGrid extends StatelessWidget {
  const KpiGrid({super.key, required this.kpis});
  final Map<String, dynamic> kpis;

  @override
  Widget build(BuildContext context) {
    Widget k(String key, String label, String Function(num) fmt, IconData icon, Color tint, Color ink) {
      final m = _m(kpis[key]);
      return KpiCard(label: label, value: fmt(_n(m['value'])), icon: icon, tint: tint, ink: ink, delta: m['delta'] is num ? m['delta'] as num : null);
    }

    String pct(num v) => '${(v * 10).round() / 10}%';
    final cards = [
      k('sales', 'المبيعات', formatEgp, Icons.payments_outlined, const Color(0xFFE6F6EC), kOk),
      k('orders', 'الطلبات', (v) => '${v.toInt()}', Icons.receipt_long_outlined, const Color(0xFFFFF0E4), const Color(0xFFB03A00)),
      k('aov', 'متوسط الطلب', formatEgp, Icons.shopping_basket_outlined, const Color(0xFFF1E8FF), const Color(0xFF6D3BD7)),
      k('customers', 'العملاء', (v) => '${v.toInt()}', Icons.people_outline, const Color(0xFFE8F0FE), const Color(0xFF1A56C4)),
      k('visits', 'الزيارات', (v) => '${v.toInt()}', Icons.visibility_outlined, const Color(0xFFE6F6F6), const Color(0xFF0B7A7A)),
      k('conversion', 'نسبة الشراء', pct, Icons.percent_rounded, const Color(0xFFFFF4D6), const Color(0xFF8A6100)),
    ];
    return GridView.count(
      crossAxisCount: 2,
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      mainAxisSpacing: 10,
      crossAxisSpacing: 10,
      childAspectRatio: 1.55,
      children: cards,
    );
  }
}

/// Daily sales as bars, with the previous period as a thin line behind.
class SalesChart extends StatelessWidget {
  const SalesChart({super.key, required this.series, required this.previous});
  final List<Map<String, dynamic>> series;
  final List<num> previous;

  @override
  Widget build(BuildContext context) {
    final cur = series.map((e) => _n(e['sales'])).toList();
    if (cur.isEmpty) return const SizedBox.shrink();
    return Container(
      padding: const EdgeInsets.fromLTRB(14, 14, 14, 10),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          const Text('المبيعات يوم بيوم', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
          const Spacer(),
          Container(width: 14, height: 6, decoration: BoxDecoration(color: kOrange, borderRadius: BorderRadius.circular(4))),
          const SizedBox(width: 4),
          const Text('دلوقتي', style: TextStyle(fontSize: 11, color: kMuted)),
          const SizedBox(width: 10),
          Container(width: 14, height: 2, color: kMuted),
          const SizedBox(width: 4),
          const Text('قبلها', style: TextStyle(fontSize: 11, color: kMuted)),
        ]),
        const SizedBox(height: 12),
        SizedBox(height: 130, width: double.infinity, child: CustomPaint(painter: _ChartPainter(cur, previous))),
        const SizedBox(height: 6),
        Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
          Text(_s(series.first['date'] ?? series.first['day']).split('-').reversed.take(2).join('/'), style: const TextStyle(fontSize: 10.5, color: kMuted)),
          Text('الأعلى: ${formatEgp(cur.reduce((a, b) => a > b ? a : b))}', style: const TextStyle(fontSize: 10.5, color: kMuted)),
          Text(_s(series.last['date'] ?? series.last['day']).split('-').reversed.take(2).join('/'), style: const TextStyle(fontSize: 10.5, color: kMuted)),
        ]),
      ]),
    );
  }
}

class _ChartPainter extends CustomPainter {
  _ChartPainter(this.cur, this.prev);
  final List<num> cur;
  final List<num> prev;

  @override
  void paint(Canvas canvas, Size size) {
    final all = [...cur, ...prev];
    final top = all.isEmpty ? 1.0 : all.reduce((a, b) => a > b ? a : b).toDouble();
    final max = top <= 0 ? 1.0 : top;
    final slot = size.width / cur.length;
    final bar = Paint()..color = kOrange;
    final base = Paint()..color = kLine..strokeWidth = 1;
    canvas.drawLine(Offset(0, size.height), Offset(size.width, size.height), base);
    for (var i = 0; i < cur.length; i++) {
      final h = cur[i] <= 0 ? 2.0 : (cur[i] / max) * (size.height - 4);
      final w = (slot * .62).clamp(2.0, 18.0);
      canvas.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(i * slot + (slot - w) / 2, size.height - h, w, h), const Radius.circular(3)), bar..color = cur[i] <= 0 ? kLine : kOrange);
    }
    if (prev.length == cur.length && prev.isNotEmpty) {
      final line = Paint()..color = kMuted..strokeWidth = 1.6..style = PaintingStyle.stroke;
      final path = Path();
      for (var i = 0; i < prev.length; i++) {
        final p = Offset(i * slot + slot / 2, size.height - (prev[i] / max) * (size.height - 4));
        i == 0 ? path.moveTo(p.dx, p.dy) : path.lineTo(p.dx, p.dy);
      }
      canvas.drawPath(path, line);
    }
  }

  @override
  bool shouldRepaint(covariant _ChartPainter old) => old.cur != cur || old.prev != prev;
}

class TopProducts extends StatelessWidget {
  const TopProducts({super.key, required this.items});
  final List<Map<String, dynamic>> items;

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) return const SizedBox.shrink();
    return Column(children: [
      for (var i = 0; i < items.length; i++)
        Container(
          margin: const EdgeInsets.only(bottom: 8),
          padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
          child: Row(children: [
            Container(width: 24, alignment: Alignment.center, child: Text('${i + 1}', style: const TextStyle(fontWeight: FontWeight.w900, color: kOrange))),
            ClipRRect(borderRadius: BorderRadius.circular(10), child: SizedBox(width: 46, height: 56, child: NetImage(url: MediaImage.fromJson(items[i]['image'])?.url(preferred: 'sm')))),
            const SizedBox(width: 10),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(_s(_m(items[i]['name'])['ar']), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                Text('اتباع ${_n(items[i]['qty']).toInt()} قطعة', style: const TextStyle(color: kMuted, fontSize: 12)),
              ]),
            ),
            Text(formatEgp(_n(items[i]['revenue'])), style: const TextStyle(fontWeight: FontWeight.w900, color: kOk)),
          ]),
        ),
    ]);
  }
}

/// Products missing description / material / sizes (they hurt sales and the AI assistant's answers).
class DataGapsCard extends StatelessWidget {
  const DataGapsCard({super.key, required this.gaps});
  final Map<String, dynamic> gaps;

  @override
  Widget build(BuildContext context) {
    final incomplete = _n(gaps['incomplete']).toInt();
    if (incomplete <= 0) return const SizedBox.shrink();
    Widget tag(String t, num n) => n > 0 ? Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4), decoration: BoxDecoration(color: const Color(0xFFFFF1CC), borderRadius: BorderRadius.circular(20)), child: Text('$t: ${n.toInt()}', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Color(0xFF7A5200)))) : const SizedBox.shrink();
    return _Box(
      icon: LucideIcons.clipboardList,
      title: 'بيانات ناقصة في منتجاتك',
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Text('الوصف والخامة والمقاسات بيزودوا المبيعات وبيخلّوا المساعد الذكي يجاوب العملاء صح.', style: TextStyle(color: kMuted, fontSize: 12.5, height: 1.5)),
        const SizedBox(height: 8),
        Text('$incomplete منتج من ${_n(gaps['total']).toInt()} ناقصهم حاجة', style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
        const SizedBox(height: 8),
        Wrap(spacing: 6, runSpacing: 6, children: [tag('من غير وصف', _n(gaps['noDesc'])), tag('من غير خامة', _n(gaps['noMaterial'])), tag('من غير مقاسات', _n(gaps['noSizes']))]),
        const SizedBox(height: 6),
        for (final p in _l(gaps['items']))
          ListTile(
            contentPadding: EdgeInsets.zero,
            dense: true,
            title: Text(_s(_m(p['name'])['ar']), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700)),
            subtitle: Text((p['missing'] is List ? p['missing'] as List : const []).map((m) => m == 'desc' ? 'وصف' : m == 'material' ? 'خامة' : 'مقاسات').join(' · '), style: const TextStyle(fontSize: 12)),
            trailing: const Text('كمّل', style: TextStyle(color: kOrange, fontWeight: FontWeight.w800)),
            onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => EditProductScreen(productId: _n(p['id']).toInt()))),
          ),
      ]),
    );
  }
}

/// Weekly coach report (AI summary + tips). Loaded when the card scrolls into view.
class WeeklyReportCard extends StatefulWidget {
  const WeeklyReportCard({super.key});

  @override
  State<WeeklyReportCard> createState() => _WeeklyReportCardState();
}

class _WeeklyReportCardState extends State<WeeklyReportCard> {
  late Future<Map<String, dynamic>> _f = context.read<Repository>().ownerWeeklyReport();
  bool _refreshing = false;

  Future<void> _again() async {
    setState(() => _refreshing = true);
    final next = context.read<Repository>().ownerWeeklyReport(refresh: true);
    setState(() {
      _f = next;
    });
    try {
      await next;
    } catch (_) {}
    if (mounted) setState(() => _refreshing = false);
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Map<String, dynamic>>(
        future: _f,
        builder: (context, snap) {
          if (snap.hasError) return const SizedBox.shrink();
          final r = snap.data;
          return _Box(
            icon: LucideIcons.sparkles,
            title: 'تقرير الأسبوع',
            trailing: IconButton(visualDensity: VisualDensity.compact, onPressed: _refreshing ? null : _again, icon: const Icon(Icons.refresh_rounded, size: 20, color: kMuted)),
            child: r == null
                ? const Padding(padding: EdgeInsets.all(12), child: Center(child: SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.2))))
                : Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(_s(r['summary']), style: const TextStyle(height: 1.6, color: kNavy)),
                    const SizedBox(height: 8),
                    for (final t in (r['tips'] is List ? r['tips'] as List : const []))
                      Padding(padding: const EdgeInsets.only(bottom: 6), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [const Icon(Icons.lightbulb_outline, size: 16, color: kOrange), const SizedBox(width: 6), Expanded(child: Text('$t', style: const TextStyle(fontSize: 13, height: 1.5)))])),
                  ]),
          );
        },
      );
}

/// What shoppers photographed and could not find (market-wide) vs what this shop already has.
class DemandCard extends StatefulWidget {
  const DemandCard({super.key});

  @override
  State<DemandCard> createState() => _DemandCardState();
}

class _DemandCardState extends State<DemandCard> {
  late final Future<Map<String, dynamic>> _f = context.read<Repository>().ownerVisualDemand();

  @override
  Widget build(BuildContext context) => FutureBuilder<Map<String, dynamic>>(
        future: _f,
        builder: (context, snap) {
          final r = snap.data;
          if (r == null || r['enabled'] != true) return const SizedBox.shrink();
          final items = _l(r['items']);
          if (items.isEmpty) return const SizedBox.shrink();
          return _Box(
            icon: LucideIcons.search,
            title: 'الناس بتدوّر على إيه؟',
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('قطع عملاء صوّروها ومالقوهاش في السوق خلال آخر 30 يوم.', style: TextStyle(color: kMuted, fontSize: 12.5)),
              const SizedBox(height: 8),
              for (final d in items)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 4),
                  child: Row(children: [
                    Expanded(child: Text('${_s(d['label'])}${_m(d['colorLabel'])['ar'] == null ? '' : ' ${_s(_m(d['colorLabel'])['ar'])}'}', style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy))),
                    Text('${_n(d['people']).toInt()} شخص', style: const TextStyle(color: kMuted, fontSize: 12)),
                    const SizedBox(width: 8),
                    Text(_n(d['have']) > 0 ? 'عندك ${_n(d['have']).toInt()}' : 'مش عندك', style: TextStyle(color: _n(d['have']) > 0 ? kOk : kSale, fontSize: 12, fontWeight: FontWeight.w800)),
                  ]),
                ),
            ]),
          );
        },
      );
}

/// Quality checks on the shop's own products and notes left by Twist.
class StoreHealthCard extends StatefulWidget {
  const StoreHealthCard({super.key});

  @override
  State<StoreHealthCard> createState() => _StoreHealthCardState();
}

class _StoreHealthCardState extends State<StoreHealthCard> {
  late final Future<Map<String, dynamic>> _f = context.read<Repository>().ownerStoreHealth();
  static const _labels = {'name': 'اسم قصير (أقل من كلمتين)', 'photos': 'أقل من صورتين', 'weak': 'صورة رئيسية ضعيفة', 'desc': 'وصف قصير'};

  @override
  Widget build(BuildContext context) => FutureBuilder<Map<String, dynamic>>(
        future: _f,
        builder: (context, snap) {
          final r = snap.data;
          if (r == null) return const SizedBox.shrink();
          final issues = _l(r['issues']);
          final notes = _l(r['adminNotes']);
          if (issues.isEmpty && notes.isEmpty) return const SizedBox.shrink();
          return _Box(
            icon: LucideIcons.heartPulse,
            title: 'صحة المحل',
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              for (final i in issues)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Row(children: [
                    Container(padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3), decoration: BoxDecoration(color: const Color(0xFFFFF1CC), borderRadius: BorderRadius.circular(20)), child: Text('${_n(i['count']).toInt()}', style: const TextStyle(fontWeight: FontWeight.w900, color: Color(0xFF7A5200)))),
                    const SizedBox(width: 8),
                    Expanded(child: Text(_labels[_s(i['key'])] ?? _s(i['key']), style: const TextStyle(fontWeight: FontWeight.w700))),
                  ]),
                ),
              if (notes.isNotEmpty) ...[
                const Divider(),
                const Text('ملاحظات من Twist على منتجاتك', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                for (final n in notes.take(5))
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    dense: true,
                    title: Text(_s(n['name']), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700)),
                    subtitle: Text(_s(n['adminReviewNote']).isNotEmpty ? _s(n['adminReviewNote']) : (n['adminFlags'] is List ? (n['adminFlags'] as List).join(' · ') : ''), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12)),
                    trailing: const Icon(Icons.chevron_left),
                    onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => EditProductScreen(productId: _n(n['id']).toInt()))),
                  ),
              ],
            ]),
          );
        },
      );
}

class _Box extends StatelessWidget {
  const _Box({required this.icon, required this.title, required this.child, this.trailing});
  final IconData icon;
  final String title;
  final Widget child;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(top: 14),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Container(width: 32, height: 32, decoration: BoxDecoration(color: kOrange.withValues(alpha: .12), borderRadius: BorderRadius.circular(10)), child: Icon(icon, size: 17, color: kOrange)),
            const SizedBox(width: 10),
            Expanded(child: Text(title, style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 15))),
            if (trailing != null) trailing!,
          ]),
          const SizedBox(height: 10),
          child,
        ]),
      );
}

/// This shop's last 30 days next to the market average and its rank (numbers only; no other shop is ever named).
class BenchmarkCard extends StatefulWidget {
  const BenchmarkCard({super.key});

  @override
  State<BenchmarkCard> createState() => _BenchmarkCardState();
}

class _BenchmarkCardState extends State<BenchmarkCard> {
  late final Future<Map<String, dynamic>> _f = context.read<Repository>().ownerBenchmark();

  @override
  Widget build(BuildContext context) => FutureBuilder<Map<String, dynamic>>(
        future: _f,
        builder: (context, snap) {
          final r = snap.data;
          if (r == null || r['enough'] != true || r['mine'] is! Map) return const SizedBox.shrink();
          final me = _m(r['mine']);
          final mk = _m(r['market']);
          final pct = _n(me['salesPercentile']).toInt();
          Widget row(String label, String mine, String market, {bool? better}) => Padding(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Row(children: [
                  Expanded(flex: 3, child: Text(label, style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy, fontSize: 13))),
                  Expanded(flex: 2, child: Text(mine, textAlign: TextAlign.center, style: TextStyle(fontWeight: FontWeight.w900, color: better == null ? kNavy : (better ? kOk : kSale)))),
                  Expanded(flex: 2, child: Text(market, textAlign: TextAlign.center, style: const TextStyle(color: kMuted, fontSize: 12.5))),
                ]),
              );
          final avgOrder = _n(me['avgOrder']), mAvgOrder = _n(mk['avgOrder']);
          final cancel = _n(me['cancelRate']), mCancel = _n(mk['cancelRate']);
          final cf = me['confirmMinutes'], mcf = mk['confirmMinutes'];
          return _Box(
            icon: LucideIcons.trendingUp,
            title: 'محلك قصاد السوق (آخر 30 يوم)',
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(color: kBg, borderRadius: BorderRadius.circular(14)),
                child: Text(pct >= 50 ? 'مبيعاتك أعلى من $pct% من محلات تويست' : 'مبيعاتك أعلى من $pct% بس من المحلات. فيه مجال تتحسّن.', style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, height: 1.5)),
              ),
              const SizedBox(height: 8),
              const Row(children: [Expanded(flex: 3, child: SizedBox()), Expanded(flex: 2, child: Text('محلك', textAlign: TextAlign.center, style: TextStyle(color: kMuted, fontSize: 11.5))), Expanded(flex: 2, child: Text('متوسط السوق', textAlign: TextAlign.center, style: TextStyle(color: kMuted, fontSize: 11.5)))]),
              row('متوسط الطلب', formatEgp(avgOrder), formatEgp(mAvgOrder), better: avgOrder >= mAvgOrder),
              row('نسبة الإلغاء', '${cancel.toInt()}%', '${mCancel.toInt()}%', better: cancel <= mCancel),
              if (cf != null && mcf != null) row('سرعة تأكيد الطلب', '${_n(cf).toInt()} د', '${_n(mcf).toInt()} د', better: _n(cf) <= _n(mcf)),
              const SizedBox(height: 4),
              Text('الأرقام مجمّعة من ${_n(r['stores']).toInt()} محل ومن غير ذكر أي محل بالاسم.', style: const TextStyle(color: kMuted, fontSize: 11.5)),
            ]),
          );
        },
      );
}
