import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

const _kind = <String, String>{
  'shop': 'نتائج منتجات',
  'faq': 'أسئلة خدمة',
  'advice': 'نصايح وعناية',
  'clarify': 'أسئلة توضيح',
  'none': 'مفيش نتيجة',
  'fallback': 'مفهمتش',
  'greeting': 'تحية وشكر',
  'photo': 'صور',
  'other': 'أخرى',
};

num _n(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);
List<Map<String, dynamic>> _l(Object? v) => v is List ? v.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : [];
String _sec(Object? ms) => '${(_n(ms) / 1000).toStringAsFixed(1)} ث';

/// Real questions customers typed to Twila, the ones it could not answer, and its speed (web: «أسئلة تويلا وسرعتها»).
class AdminStylistLogScreen extends StatefulWidget {
  const AdminStylistLogScreen({super.key});

  @override
  State<AdminStylistLogScreen> createState() => _AdminStylistLogScreenState();
}

class _AdminStylistLogScreenState extends State<AdminStylistLogScreen> {
  int _days = 30;
  late Future<Map<String, dynamic>> _future = _load();

  Future<Map<String, dynamic>> _load() async {
    final j = await context.read<AdminRepository>().adminCall('GET', '/stylist-log', query: {'days': '$_days'});
    return j is Map ? Map<String, dynamic>.from(j) : <String, dynamic>{};
  }

  void _reload() => setState(() {
    _future = _load();
  });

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

  Widget _title(String t, [String? sub]) => Padding(
        padding: const EdgeInsets.only(top: 18, bottom: 8),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(t, style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 15)),
          if (sub != null) Text(sub, style: const TextStyle(color: kMuted, fontSize: 12.5)),
        ]),
      );

  Widget _row(String text, String mid, String end) => Container(
        margin: const EdgeInsets.only(bottom: 6),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(12), border: Border.all(color: kLine)),
        child: Row(children: [
          Expanded(child: Text(text, maxLines: 2, overflow: TextOverflow.ellipsis)),
          if (mid.isNotEmpty) Padding(padding: const EdgeInsets.symmetric(horizontal: 8), child: Text(mid, style: const TextStyle(color: kMuted, fontSize: 11.5))),
          Text(end, style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
        ]),
      );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'أسئلة تويلا وسرعتها'),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 10, 12, 4),
          child: SegmentedButton<int>(
            segments: const [ButtonSegment(value: 7, label: Text('٧ أيام')), ButtonSegment(value: 30, label: Text('٣٠ يوم')), ButtonSegment(value: 90, label: Text('٩٠ يوم'))],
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
              final lat = d['latency'] is Map ? Map<String, dynamic>.from(d['latency'] as Map) : <String, dynamic>{};
              final kinds = (d['kinds'] is Map ? Map<String, dynamic>.from(d['kinds'] as Map) : <String, dynamic>{}).entries.toList()..sort((a, b) => _n(b.value).compareTo(_n(a.value)));
              final maxKind = kinds.fold<num>(1, (m, e) => _n(e.value) > m ? _n(e.value) : m);
              final lost = _l(d['lost']);
              final slow = _l(d['slow']);
              final top = _l(d['top']);
              return ListView(
                padding: const EdgeInsets.fromLTRB(12, 8, 12, 30),
                children: [
                  Row(children: [_kpi('عدد الرسايل', '${_n(d['total']).round()}'), const SizedBox(width: 8), _kpi('اتجاوبت فعلًا', '${_n(d['answeredRate']).round()}٪')]),
                  const SizedBox(height: 8),
                  Row(children: [_kpi('متوسط زمن الرد', _sec(lat['avg'])), const SizedBox(width: 8), _kpi('أبطأ ١٠٪ من الردود', _sec(lat['p95']))]),
                  _title('أسئلة ملقتش لها رد', 'دي أهم حاجة تتضاف لتويلا: اللي اتكررت أكتر فوق'),
                  if (lost.isEmpty) const Padding(padding: EdgeInsets.all(14), child: Text('مفيش أسئلة من غير رد في الفترة دي.', style: TextStyle(color: kMuted))),
                  for (final x in lost) _row('${x['text'] ?? ''}', x['kind'] == 'none' ? 'مفيش نتيجة' : 'مفهمتش', '${_n(x['n']).round()}'),
                  _title('الردود الأبطأ', 'لو الأرقام كبيرة غالبًا السبب موديل اللغة الاحتياطي'),
                  if (slow.isEmpty) const Padding(padding: EdgeInsets.all(14), child: Text('لسه مفيش بيانات.', style: TextStyle(color: kMuted))),
                  for (final x in slow) _row('${x['text'] ?? ''}', _kind['${x['kind']}'] ?? '${x['kind']}', _sec(x['ms'])),
                  _title('الرسايل حسب النوع'),
                  for (final e in kinds)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: Column(children: [
                        Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [Text(_kind[e.key] ?? e.key), Text('${_n(e.value).round()}', style: const TextStyle(fontWeight: FontWeight.w800))]),
                        const SizedBox(height: 4),
                        ClipRRect(borderRadius: BorderRadius.circular(6), child: LinearProgressIndicator(value: (_n(e.value) / maxKind).toDouble().clamp(0.0, 1.0), minHeight: 6, backgroundColor: kSurface, color: kOrange)),
                      ]),
                    ),
                  _title('أكتر الأسئلة والنصايح استخدامًا'),
                  for (final x in top) _row('${x['ref'] ?? ''}', '', '${_n(x['n']).round()}'),
                ],
              );
            },
          ),
        ),
      ]),
    );
  }
}
