import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

num _n(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);
String _t(Object? v) => v == null ? '' : v.toString();
List<Map<String, dynamic>> _l(Object? v) => v is List ? [for (final e in v) if (e is Map) Map<String, dynamic>.from(e)] : const [];

/// Growth and catalogue health: trending products, shops with thin product data, low ratings, sold-out items.
class AdminCatalogHealthScreen extends StatefulWidget {
  const AdminCatalogHealthScreen({super.key});

  @override
  State<AdminCatalogHealthScreen> createState() => _AdminCatalogHealthScreenState();
}

class _AdminCatalogHealthScreenState extends State<AdminCatalogHealthScreen> {
  late Future<Map<String, dynamic>> _future = context.read<AdminRepository>().growth();

  Future<void> _refresh() async {
    final next = context.read<AdminRepository>().growth();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  Widget _card(String title, String sub, List<Widget> rows, {String? empty}) => Container(
        margin: const EdgeInsets.only(bottom: 14),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(title, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 15.5, color: kNavy)),
          Text(sub, style: const TextStyle(color: kMuted, fontSize: 12)),
          const SizedBox(height: 8),
          if (rows.isEmpty)
            Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Text(empty ?? 'لسه مفيش بيانات كفاية.', style: const TextStyle(color: kMuted)))
          else
            ...rows,
        ]),
      );

  Widget _line(String title, String? sub, List<Widget> trailing) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 7),
        child: Row(children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700)),
              if (sub != null && sub.isNotEmpty) Text(sub, style: const TextStyle(color: kMuted, fontSize: 12)),
            ]),
          ),
          ...trailing,
        ]),
      );

  Widget _pill(String text, Color color) => Container(
        margin: const EdgeInsetsDirectional.only(start: 6),
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        decoration: BoxDecoration(color: color.withValues(alpha: .12), borderRadius: BorderRadius.circular(8)),
        child: Text(text, style: TextStyle(color: color, fontWeight: FontWeight.w800, fontSize: 11.5)),
      );

  Widget _kpi(String label, int value) => Expanded(
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 6),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
          child: Column(children: [
            Text('$value', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 18, color: kNavy)),
            const SizedBox(height: 2),
            Text(label, textAlign: TextAlign.center, style: const TextStyle(color: kMuted, fontSize: 11.5)),
          ]),
        ),
      );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'النمو وصحة الكتالوج'),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
          final d = snap.requireData;
          final trending = _l(d['trending']);
          final seo = _l(d['seo']);
          final oos = _l(d['outOfStock']);
          final weak = _l(d['weakStores']);
          final seg = d['segments'] is Map ? Map<String, dynamic>.from(d['segments'] as Map) : <String, dynamic>{};
          return RefreshIndicator(
            onRefresh: _refresh,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(14, 14, 14, 40),
              children: [
                Row(children: [
                  _kpi('منتجات صاعدة', trending.length),
                  const SizedBox(width: 8),
                  _kpi('محلات ناقصة وصف', seo.length),
                  const SizedBox(width: 8),
                  _kpi('محلات فيها منتج خلص', oos.length),
                ]),
                const SizedBox(height: 14),
                _card('منتجات الأسبوع الأكتر مشاهدة', 'آخر ٧ أيام مقابل الأسبوع اللي قبله', [
                  for (final p in trending)
                    _line(_t(p['name']), _t(p['store']), [
                      if (p['lowStock'] == true) _pill('المخزون قليل', const Color(0xFFB45309)),
                      if (p['growth'] != null) _pill('${_n(p['growth']) >= 0 ? '↑' : '↓'} ${_n(p['growth']).abs()}٪', _n(p['growth']) >= 0 ? kOk : kSale),
                      Padding(padding: const EdgeInsetsDirectional.only(start: 8), child: Text('${_n(p['views'])} مشاهدة', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12.5))),
                    ]),
                ]),
                _card('محلات منتجاتها ناقصة بيانات', 'الوصف وعنوان البحث بيفرقوا في ظهور المنتج على جوجل', [
                  for (final s in seo) _line(_t(s['name']), '${_n(s['noDesc'])} من ${_n(s['products'])} من غير وصف · ${_n(s['noSeo'])} من غير SEO', const []),
                ], empty: 'كل المنتجات مكتملة ✅'),
                _card('شرائح العملاء', 'عددهم بس. التصدير متاح من الموقع.', [
                  _line('عملاء كرروا الشراء', '${_n(seg['repeat'])} من ${_n(seg['customers'])} عميل', const []),
                  _line('عملاء بطّلوا يشتروا (٣٠ يوم+)', '${_n(seg['lapsed'])} عميل', const []),
                ]),
                _card('محلات تقييمها منخفض', 'ليها ٣ تقييمات أو أكتر، الأضعف أولاً', [
                  for (final s in weak) _line(_t(s['name']), '${_n(s['ratingCount'])} تقييم', [Text('${_n(s['rating']).toStringAsFixed(1)} ★', style: const TextStyle(fontWeight: FontWeight.w800))]),
                ], empty: 'لسه مفيش محلات عندها تقييمات كفاية.'),
                _card('منتجات خلصت', 'المحل بيجيله تنبيه مرة في اليوم', [
                  for (final s in oos) _line(_t(s['name']), null, [Text('${_n(s['n'])} منتج', style: const TextStyle(color: kMuted))]),
                ], empty: 'مفيش منتج خالص ✅'),
              ],
            ),
          );
        },
      ),
    );
  }
}
