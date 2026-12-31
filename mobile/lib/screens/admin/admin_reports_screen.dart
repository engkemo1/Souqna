import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';

const _flagText = <String, String>{
  'overdue': 'فيه طلبات ما اتردش عليها بقالها أكتر من ساعتين',
  'slow': 'بيتأخر في تأكيد الطلبات (أكتر من ساعة في المتوسط)',
  'cancels': 'نسبة الإلغاء عالية (٢٠٪ أو أكتر)',
  'quiet': 'مفيش ولا طلب في الفترة دي',
};

num _n(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);

String _mins(Object? m) {
  if (m == null) return '—';
  final v = _n(m);
  return v < 60 ? '${v.round()} دقيقة' : '${(v / 60).toStringAsFixed(1)} ساعة';
}

/// Store performance report: who sells most, who does not answer, average confirm time (web: «تقارير المحلات»).
class AdminReportsScreen extends StatefulWidget {
  const AdminReportsScreen({super.key});

  @override
  State<AdminReportsScreen> createState() => _AdminReportsScreenState();
}

class _AdminReportsScreenState extends State<AdminReportsScreen> {
  int _days = 30;
  late Future<Map<String, dynamic>> _future = _load();

  Future<Map<String, dynamic>> _load() async {
    final j = await context.read<AdminRepository>().adminCall('GET', '/reports/stores', query: {'days': '$_days'});
    return j is Map ? Map<String, dynamic>.from(j) : <String, dynamic>{};
  }

  void _reload() => setState(() {
    _future = _load();
  });

  Map<String, dynamic>? _last;

  /// One CSV for all shops (Excel-friendly) to share or keep for collecting commission and subscriptions.
  Future<void> _export() async {
    final d = _last;
    if (d == null) return;
    final items = (d['items'] is List ? d['items'] as List : const []).whereType<Map>().toList();
    String q(Object? v) => '"${'$v'.replaceAll('"', '""')}"';
    final rows = <List<Object?>>[
      ['المحل', 'صاحب المحل', 'الموبايل', 'الطلبات', 'المبيعات', 'نسبة الإلغاء %', 'طلبات متأخرة', 'مستحق للمحل (خصم Twist)', 'متوسط التأكيد (دقيقة)', 'ملاحظات'],
      for (final s in items) [s['name'], s['owner'], s['phone'], s['orders'], s['revenue'], s['cancelRate'], s['overdue'], s['owed'], s['confirmMinutes'] ?? '', (s['flags'] is List ? (s['flags'] as List).map((f) => _flagText['$f'] ?? '$f').join(' | ') : '')],
    ];
    final csv = rows.map((r) => r.map(q).join(',')).join('\n');
    await Share.shareXFiles([XFile.fromData(Uint8List.fromList([0xEF, 0xBB, 0xBF, ...utf8.encode(csv)]), mimeType: 'text/csv', name: 'twist-stores-report-$_days-days.csv')], text: 'تقرير المحلات آخر $_days يوم');
  }

  String _wa(String phone) {
    var d = phone.replaceAll(RegExp(r'[^0-9]'), '');
    if (d.startsWith('0')) d = '20${d.substring(1)}';
    return d;
  }

  Widget _kpi(String label, String value) => Expanded(
        child: Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(label, style: const TextStyle(color: kMuted, fontSize: 12)),
            const SizedBox(height: 4),
            Text(value, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kNavy)),
          ]),
        ),
      );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'تقارير المحلات', actions: [IconButton(tooltip: 'تصدير CSV', onPressed: _export, icon: const Icon(Icons.ios_share_rounded))]),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 10, 12, 4),
          child: SegmentedButton<int>(
            segments: const [
              ButtonSegment(value: 7, label: Text('٧ أيام')),
              ButtonSegment(value: 30, label: Text('٣٠ يوم')),
              ButtonSegment(value: 90, label: Text('٩٠ يوم')),
            ],
            selected: {_days},
            onSelectionChanged: (s) {
              _days = s.first;
              _reload();
            },
          ),
        ),
        Expanded(
          child: FutureBuilder<Map<String, dynamic>>(
            future: _future,
            builder: (context, snap) {
              if (snap.connectionState != ConnectionState.done) return const LoadingView();
              if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _reload);
              final d = snap.requireData;
              _last = d;
              final t = d['totals'] is Map ? Map<String, dynamic>.from(d['totals'] as Map) : <String, dynamic>{};
              final items = (d['items'] is List ? d['items'] as List : []).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
              if (items.isEmpty) return const EmptyState(icon: Icons.bar_chart_rounded, title: 'مفيش محلات');
              final attention = items.where((s) => s['flags'] is List && (s['flags'] as List).isNotEmpty).toList();
              final maxRev = items.fold<num>(1, (m, s) => _n(s['revenue']) > m ? _n(s['revenue']) : m);
              return RefreshIndicator(
                onRefresh: () async {
                  _reload();
                  try {
                    await _future;
                  } catch (_) {}
                },
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.fromLTRB(12, 8, 12, 30),
                  children: [
                    Row(children: [
                      _kpi('الطلبات', '${_n(t['orders']).round()}'),
                      const SizedBox(width: 8),
                      _kpi('المبيعات', formatEgp(_n(t['revenue']))),
                    ]),
                    const SizedBox(height: 8),
                    Row(children: [
                      _kpi('متوسط التأكيد', _mins(t['confirmMinutes'])),
                      const SizedBox(width: 8),
                      _kpi('نسبة الإلغاء', '${_n(t['cancelRate']).round()}٪'),
                    ]),
                    if (attention.isNotEmpty) ...[
                      const SizedBox(height: 18),
                      Text('محتاجين متابعة (${attention.length})', style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 15)),
                      const SizedBox(height: 8),
                      for (final s in attention)
                        Container(
                          margin: const EdgeInsets.only(bottom: 8),
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(color: const Color(0xFFFFF8E6), borderRadius: BorderRadius.circular(14), border: Border.all(color: const Color(0xFFF2D58A))),
                          child: Row(children: [
                            const Icon(Icons.warning_amber_rounded, color: Color(0xFFB45309)),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                Text('${s['name'] ?? ''}', style: const TextStyle(fontWeight: FontWeight.w800)),
                                Text((s['flags'] as List).map((f) => _flagText['$f'] ?? '$f').join(' · '), style: const TextStyle(color: kMuted, fontSize: 12.5)),
                              ]),
                            ),
                            if ('${s['phone'] ?? ''}'.isNotEmpty)
                              IconButton(
                                tooltip: 'واتساب',
                                icon: const Icon(Icons.chat_outlined, color: kOk),
                                onPressed: () => openAppLink(
                                  context,
                                  'https://wa.me/${_wa('${s['phone']}')}?text=${Uri.encodeComponent('أهلاً ${s['owner'] ?? ''}، بنراجع الأداء على Twist وحبينا نطمن عليك.')}',
                                  external: true,
                                ),
                              ),
                          ]),
                        ),
                    ],
                    const SizedBox(height: 18),
                    const Text('ترتيب المحلات بالمبيعات', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 15)),
                    const SizedBox(height: 8),
                    for (var i = 0; i < items.length; i++)
                      Container(
                        margin: const EdgeInsets.only(bottom: 8),
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Row(children: [
                            SizedBox(width: 26, child: Text('${i + 1}', style: const TextStyle(color: kMuted))),
                            Expanded(child: Text('${items[i]['name'] ?? ''}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800))),
                            if ('${items[i]['status']}' != 'active') Padding(padding: const EdgeInsetsDirectional.only(end: 8), child: Text('${items[i]['status']}', style: const TextStyle(color: kSale, fontSize: 11.5))),
                            Text(formatEgp(_n(items[i]['revenue'])), style: const TextStyle(fontWeight: FontWeight.w900)),
                          ]),
                          const SizedBox(height: 8),
                          ClipRRect(
                            borderRadius: BorderRadius.circular(6),
                            child: LinearProgressIndicator(value: (_n(items[i]['revenue']) / maxRev).toDouble().clamp(0.0, 1.0), minHeight: 6, backgroundColor: kSurface, color: kOrange),
                          ),
                          const SizedBox(height: 8),
                          Wrap(spacing: 14, runSpacing: 2, children: [
                            Text('${_n(items[i]['orders']).round()} طلب', style: const TextStyle(color: kMuted, fontSize: 12.5)),
                            Text('تأكيد: ${_mins(items[i]['confirmMinutes'])}', style: const TextStyle(color: kMuted, fontSize: 12.5)),
                            Text('توصيل: ${items[i]['deliverHours'] == null ? '—' : '${_n(items[i]['deliverHours'])} ساعة'}', style: const TextStyle(color: kMuted, fontSize: 12.5)),
                            Text('إلغاء: ${_n(items[i]['cancelRate']).round()}٪', style: const TextStyle(color: kMuted, fontSize: 12.5)),
                            if (_n(items[i]['owed']) > 0) Text('مستحق خصومات المنصة: ${formatEgp(_n(items[i]['owed']))}', style: const TextStyle(color: kMuted, fontSize: 12.5)),
                          ]),
                        ]),
                      ),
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
