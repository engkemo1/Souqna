import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

num _n(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);
String _t(Object? v) => v == null ? '' : v.toString();
List<Map<String, dynamic>> _l(Object? v) => v is List ? [for (final e in v) if (e is Map) Map<String, dynamic>.from(e)] : const [];
Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

/// Market analytics: revenue, commission, buying funnel, searches, customers and the store scoreboard.
class AdminInsightsScreen extends StatefulWidget {
  const AdminInsightsScreen({super.key});

  @override
  State<AdminInsightsScreen> createState() => _AdminInsightsScreenState();
}

class _AdminInsightsScreenState extends State<AdminInsightsScreen> {
  int _days = 30;
  late Future<List<Map<String, dynamic>>> _future = _load();

  Future<List<Map<String, dynamic>>> _load() {
    final r = context.read<AdminRepository>();
    return Future.wait<Map<String, dynamic>>([r.insights(_days), r.commission(_days).catchError((_) => <String, dynamic>{})]);
  }

  Future<void> _refresh() async {
    final next = _load();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  Future<void> _export(String kind, String name) async {
    try {
      final bytes = await context.read<AdminRepository>().exportCsv(kind, _days);
      await Share.shareXFiles(
        [XFile.fromData(Uint8List.fromList(bytes), mimeType: 'text/csv', name: 'twist-$name.csv')],
        fileNameOverrides: ['twist-$name-${_days}d.csv'],
      );
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  String _egp(Object? v) => formatEgp(_n(v));

  Widget _card(String title, List<Widget> children, {String? sub}) => Container(
        margin: const EdgeInsets.only(bottom: 14),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(title, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 15.5, color: kNavy)),
          if (sub != null) Text(sub, style: const TextStyle(color: kMuted, fontSize: 12)),
          const SizedBox(height: 10),
          ...children,
        ]),
      );

  Widget _row(String label, String value, {Color? color, bool bold = false}) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 6),
        child: Row(children: [
          Expanded(child: Text(label, style: TextStyle(fontWeight: bold ? FontWeight.w800 : FontWeight.w500))),
          Text(value, style: TextStyle(fontWeight: bold ? FontWeight.w900 : FontWeight.w700, color: color ?? kInk)),
        ]),
      );

  Widget _bar(String label, num n, num max, String tail) => Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text(label, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13.5))),
            Text(tail, style: const TextStyle(color: kMuted, fontSize: 12.5)),
          ]),
          const SizedBox(height: 4),
          ClipRRect(
            borderRadius: BorderRadius.circular(8),
            child: LinearProgressIndicator(value: max <= 0 ? 0 : (n / max).clamp(0.02, 1).toDouble(), minHeight: 9, backgroundColor: const Color(0xFFEFF1F5), color: kOrange),
          ),
        ]),
      );

  Widget _kpi(String label, String value) => Expanded(
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 8),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
          child: Column(children: [
            FittedBox(fit: BoxFit.scaleDown, child: Text(value, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kNavy))),
            const SizedBox(height: 2),
            Text(label, textAlign: TextAlign.center, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 11.5)),
          ]),
        ),
      );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'تحليلات السوق', subtitle: 'آخر $_days يوم'),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(14, 12, 14, 6),
          child: Row(children: [
            Expanded(
              child: SegmentedButton<int>(
                segments: const [ButtonSegment(value: 7, label: Text('٧ أيام')), ButtonSegment(value: 30, label: Text('٣٠ يوم')), ButtonSegment(value: 90, label: Text('٩٠ يوم'))],
                selected: {_days},
                onSelectionChanged: (s) {
                  _days = s.first;
                  _refresh();
                },
              ),
            ),
            PopupMenuButton<String>(
              tooltip: 'تصدير CSV',
              icon: const Icon(Icons.file_download_outlined, color: kNavy),
              onSelected: (v) => _export(v, v),
              itemBuilder: (_) => const [
                PopupMenuItem(value: 'orders', child: Text('تصدير الطلبات')),
                PopupMenuItem(value: 'stores', child: Text('تصدير ترتيب المحلات')),
                PopupMenuItem(value: 'search-gaps', child: Text('تصدير كلمات البحث الفاضية')),
              ],
            ),
          ]),
        ),
        Expanded(
          child: FutureBuilder<List<Map<String, dynamic>>>(
            future: _future,
            builder: (context, snap) {
              if (snap.connectionState != ConnectionState.done) return const LoadingView();
              if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
              final data = snap.requireData[0];
              final com = snap.requireData[1];
              final rev = _m(data['revenue']);
              final cu = _m(data['customers']);
              final se = _m(data['search']);
              final funnel = _l(data['funnel']);
              final maxF = funnel.fold<num>(1, (a, s) => _n(s['n']) > a ? _n(s['n']) : a);
              final cities = _l(cu['cities']);
              final maxC = cities.fold<num>(1, (a, c) => _n(c['orders']) > a ? _n(c['orders']) : a);
              final clawbacks = _l(com['clawbacks']);
              final comStores = _l(com['stores']);
              final gaps = _l(se['gaps']);
              final top = _l(se['top']);
              final score = _l(data['scorecard']);
              final net = _n(rev['net']);
              return RefreshIndicator(
                onRefresh: _refresh,
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.fromLTRB(14, 8, 14, 40),
                  children: [
                    Row(children: [
                      _kpi('إجمالي المبيعات', _egp(rev['gmv'])),
                      const SizedBox(width: 8),
                      _kpi('الطلبات', '${_n(rev['orders'])}'),
                      const SizedBox(width: 8),
                      _kpi('متوسط الطلب', _egp(cu['avgOrder'])),
                    ]),
                    const SizedBox(height: 14),
                    _card('إيراد المنصة (تقديري)', [
                      _row('رسوم التوصيل من العملاء', _egp(rev['deliveryFees'])),
                      _row('حصة المحلات في التوصيل', _egp(rev['sponsors'])),
                      _row('أجور المناديب', '− ${_egp(rev['courierCosts'])}', color: kSale),
                      _row('اشتراكات المحلات', _egp(rev['subscriptions'])),
                      _row('عمولة تويست', _egp(rev['commission'])),
                      _row('خصومات المنصة', '− ${_egp(rev['platformDiscounts'])}', color: kSale),
                      const Divider(),
                      _row('الصافي التقديري', _egp(net), color: net >= 0 ? kOk : kSale, bold: true),
                      if (_n(rev['wageMissingRuns']) > 0) Text('فيه ${_n(rev['wageMissingRuns'])} رحلة أجرها مش متسجل، فالصافي أعلى من الحقيقي.', style: const TextStyle(color: Color(0xFFB45309), fontSize: 12)),
                    ]),
                    if (com.isNotEmpty)
                      _card('العمولة والمستحقات', [
                        if (clawbacks.isNotEmpty) ...[
                          Container(
                            padding: const EdgeInsets.all(10),
                            margin: const EdgeInsets.only(bottom: 8),
                            decoration: BoxDecoration(color: const Color(0xFFFEF2F2), borderRadius: BorderRadius.circular(12)),
                            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              Text('محتاج استرجاع من المحلات (${clawbacks.length})', style: const TextStyle(color: kSale, fontWeight: FontWeight.w800, fontSize: 13)),
                              for (final c in clawbacks) _row('${_t(c['store'])} · #${_t(c['number'])} · ${_t(c['status']) == 'cancelled' ? 'اتلغى' : 'مرتجع'}', _egp(c['owedBack'])),
                            ]),
                          ),
                        ],
                        if (comStores.isEmpty) const Text('مفيش أوردرات متسلّمة في الفترة دي.', style: TextStyle(color: kMuted)),
                        for (final s in comStores) _row('${_t(s['name'])} · ${_n(s['orders'])} أوردر · ${_t(s['rate'])}٪', _egp(s['commission'])),
                      ]),
                    _card('رحلة الشراء', [
                      for (final s in funnel) _bar(_t(s['label']), _n(s['n']), maxF, s['ofPrev'] == null ? '${_n(s['n'])}' : '${_n(s['n'])} · ${_n(s['ofPrev'])}٪ من اللي قبله'),
                    ], sub: 'الناس بتقع فين؟'),
                    _card('بيدوّروا على إيه ومش بيلاقوه', [
                      if (gaps.isEmpty) const Text('لسه مفيش كلمات بدون نتيجة.', style: TextStyle(color: kMuted)),
                      for (final g in gaps.take(15)) _row(_t(g['term']), '${_n(g['misses'])} مرة', color: kSale),
                      if (top.isNotEmpty) ...[
                        const Divider(),
                        const Text('أكتر كلمات بتتبحث', style: TextStyle(fontWeight: FontWeight.w800)),
                        for (final g in top.take(10)) _row(_t(g['term']), '${_n(g['searches'])}'),
                      ],
                      if (_m(se['totals']).isNotEmpty) Text('${_n(_m(se['totals'])['searches'])} عملية بحث، منها ${_n(_m(se['totals'])['misses'])} من غير نتيجة.', style: const TextStyle(color: kMuted, fontSize: 12)),
                    ], sub: 'طلب حقيقي تقدر تقوله للمحلات يوفروه'),
                    _card('العملاء', [
                      Row(children: [
                        _kpi('عملاء جداد', '${_n(cu['newCustomers'])}'),
                        const SizedBox(width: 8),
                        _kpi('راجعين', '${_n(cu['returning'])}'),
                        const SizedBox(width: 8),
                        _kpi('نسبة الراجعين', '${_n(cu['repeatRate'])}٪'),
                      ]),
                      const SizedBox(height: 14),
                      if (cities.isNotEmpty) const Text('أكتر المناطق طلباً', style: TextStyle(fontWeight: FontWeight.w800)),
                      const SizedBox(height: 8),
                      for (final c in cities) _bar(_t(c['city']), _n(c['orders']), maxC, '${_n(c['orders'])}'),
                    ]),
                    _card('ترتيب المحلات', [
                      for (var i = 0; i < score.length; i++)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 10),
                          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            CircleAvatar(radius: 13, backgroundColor: const Color(0xFFEFF1F5), child: Text('${i + 1}', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: kNavy))),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                Text(_t(score[i]['name']), style: const TextStyle(fontWeight: FontWeight.w800)),
                                Text(
                                  '${_n(score[i]['orders'])} طلب · تأكيد: ${score[i]['confirmMinutes'] == null ? '—' : '${_n(score[i]['confirmMinutes'])} د'} · إلغاء: ${_n(score[i]['cancelRate'])}٪${_n(score[i]['ratingCount']) > 0 ? ' · ★ ${_t(score[i]['rating'])}' : ''}',
                                  style: const TextStyle(color: kMuted, fontSize: 12),
                                ),
                              ]),
                            ),
                            Text(score[i]['score'] == null ? '—' : '${_n(score[i]['score'])}', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 18, color: score[i]['score'] == null ? kMuted : (_n(score[i]['score']) >= 80 ? kOk : (_n(score[i]['score']) >= 60 ? const Color(0xFFB45309) : kSale)))),
                          ]),
                        ),
                    ], sub: 'درجة من ١٠٠: سرعة الرد ٤٠٪ · قلة الإلغاء ٣٥٪ · التقييم ٢٥٪'),
                  ],
                ),
              );
            },
          ),
        ),
      ]),
    );
  }
}
