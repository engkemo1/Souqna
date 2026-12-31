import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';
import 'admin_visit_sheet.dart';

num _n(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);
String _t(Object? v) => v == null ? '' : v.toString();
List<Map<String, dynamic>> _l(Object? v) => v is List ? [for (final e in v) if (e is Map) Map<String, dynamic>.from(e)] : const [];
Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
String _pct(Object? v) => v is num ? '${v % 1 == 0 ? v.toInt() : v}٪' : '—';

/// A group that stays closed until it is needed, so the page is a short list of questions and answers.
class _Section extends StatelessWidget {
  const _Section({required this.title, required this.hint, required this.icon, required this.children, this.open = false});

  final String title;
  final String hint;
  final IconData icon;
  final List<Widget> children;
  final bool open;

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(bottom: 10),
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
        child: Material(
          color: Colors.transparent,
          child: ExpansionTile(
            initiallyExpanded: open,
            shape: const Border(),
            leading: Icon(icon, color: kOrangeInk),
            title: Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5, color: kNavy)),
            subtitle: Text(hint, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 12)),
            childrenPadding: const EdgeInsets.fromLTRB(14, 0, 14, 14),
            expandedCrossAxisAlignment: CrossAxisAlignment.stretch,
            children: children,
          ),
        ),
      );
}

Widget _bar(String label, num value, num max, String text, {Color color = kNavy, String? sub}) => Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(child: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600))),
          Text(text, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800)),
        ]),
        const SizedBox(height: 4),
        ClipRRect(borderRadius: BorderRadius.circular(6), child: LinearProgressIndicator(minHeight: 7, value: max > 0 ? (value / max).clamp(0, 1).toDouble() : 0, backgroundColor: kSurface, color: color)),
        if (sub != null) Text(sub, style: const TextStyle(color: kMuted, fontSize: 11.5)),
      ]),
    );

Widget _line(String a, String b, {String? sub, VoidCallback? onTap}) => InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 7),
        child: Row(children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(a, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
              if (sub != null && sub.isNotEmpty) Text(sub, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 11.5)),
            ]),
          ),
          const SizedBox(width: 8),
          Text(b, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, color: kNavy)),
        ]),
      ),
    );

const _empty = Padding(padding: EdgeInsets.all(10), child: Text('مفيش بيانات كفاية في الفترة دي.', textAlign: TextAlign.center, style: TextStyle(color: kMuted)));

/// Why orders are lost and what to do about it.
class VisitorInsightsPage extends StatefulWidget {
  const VisitorInsightsPage({super.key, required this.range});

  final String range;

  @override
  State<VisitorInsightsPage> createState() => _VisitorInsightsPageState();
}

class _VisitorInsightsPageState extends State<VisitorInsightsPage> with AutomaticKeepAliveClientMixin {
  late Future<(Map<String, dynamic>, Map<String, dynamic>)> _future = _load();

  @override
  bool get wantKeepAlive => true;

  Future<(Map<String, dynamic>, Map<String, dynamic>)> _load() async {
    final repo = context.read<AdminRepository>();
    final q = {'range': widget.range};
    final r = await Future.wait<dynamic>([repo.adminCall('GET', '/visitors/insights', query: q), repo.adminCall('GET', '/visitors/extras', query: q)]);
    return (_m(r[0]), _m(r[1]));
  }

  Future<void> _refresh() async {
    final next = _load();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {
      // Shown by the builder.
    }
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return RefreshIndicator(
      onRefresh: _refresh,
      child: FutureBuilder<(Map<String, dynamic>, Map<String, dynamic>)>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return scrollableState(context, const LoadingView());
          if (snap.hasError) return scrollableState(context, ErrorView(message: errorText(snap.error), onRetry: _refresh));
          final (a, x) = snap.requireData;
          final funnel = _m(a['funnel']);
          final steps = _l(funnel['steps']);
          final worst = _m(funnel['worst']);
          final sources = _l(funnel['bySource']);
          final lost = _l(x['lost']);
          final hot = _l(x['hot']);
          final offers = _l(x['offers']);
          final products = _l(a['products']).where((p) => _n(p['viewers']) >= 2 && _n(p['rate']) < 15).take(8).toList();
          final lostProducts = _l(x['lostProducts']);
          final govs = _l(a['govs']);
          final fields = _m(x['fields']);
          final fieldItems = _l(fields['items']);
          final top = steps.isEmpty ? 0 : _n(steps.first['n']);
          final govTop = govs.isEmpty ? 0 : _n(govs.first['n']);
          return ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(12, 12, 12, 40),
            children: [
              _Section(title: 'فين الناس بتقف؟', hint: worst.isEmpty ? 'من الدخول لحد الطلب' : 'أكبر خسارة بين «${_t(worst['from'])}» و«${_t(worst['to'])}»', icon: Icons.filter_alt_outlined, open: true, children: [
                if (top == 0) _empty else for (final s in steps) _bar(_t(s['label']), _n(s['n']), top, '${_n(s['n']).toInt()} · ${_pct(s['ofFirst'])}', color: _t(s['label']) == _t(worst['to']) ? kSale : kNavy),
              ]),
              _Section(title: 'ليه خسرنا الطلبات؟', hint: 'السبب والحل المقترح', icon: Icons.trending_down_rounded, open: true, children: [
                if (lost.isEmpty) const Padding(padding: EdgeInsets.all(8), child: Text('مفيش خسائر واضحة 👌', textAlign: TextAlign.center, style: TextStyle(color: kOk, fontWeight: FontWeight.w700))),
                for (final r in lost)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 7),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Row(children: [
                        Expanded(child: Text(_t(r['label']), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5))),
                        Text('${_n(r['n']).toInt()}${_n(r['value']) > 0 ? ' · ${formatEgp(_n(r['value']))}' : ''}', style: const TextStyle(fontWeight: FontWeight.w800, color: kSale, fontSize: 12.5)),
                      ]),
                      Text(_t(r['fix']), style: const TextStyle(color: kMuted, fontSize: 12, height: 1.6)),
                    ]),
                  ),
              ]),
              _Section(title: 'كلّم دول الأول', hint: 'أكتر زوار مهتمين ولسه ماطلبوش (${hot.length})', icon: Icons.local_fire_department_outlined, children: [
                if (hot.isEmpty) _empty,
                for (final v in hot) _line(visitName(v), _n(v['cart_value']) > 0 ? formatEgp(_n(v['cart_value'])) : 'اهتمام ${_n(v['score']).toInt()}', sub: [_t(v['items']), visitAgo(v['last_seen'])].where((e) => e.isNotEmpty).join(' · '), onTap: () => showVisitSheet(context, _t(v['id']))),
              ]),
              _Section(title: 'أنهي عرض بيرجّع ناس؟', hint: 'مقارنة العروض اللي اتبعتت', icon: Icons.card_giftcard_outlined, children: [
                if (offers.isEmpty) _empty,
                for (final o in offers) _line(_t(o['label']), _pct(o['rate']), sub: 'اتبعت ${_n(o['sent']).toInt()} · اشتروا ${_n(o['bought']).toInt()} · ${formatEgp(_n(o['revenue']))}'),
              ]),
              _Section(title: 'منتجات بتتشاف ومحدش بيشتريها', hint: 'راجع السعر أو الصور', icon: Icons.visibility_outlined, children: [
                if (products.isEmpty) _empty,
                for (final p in products) _line(visitPage(p['path'], p['title']), '${_n(p['viewers']).toInt()} شافوا', sub: '${_n(p['carts']).toInt()} حطوه في السلة'),
              ]),
              _Section(title: 'أكتر منتجات اتسابت في السلة', hint: 'بقيمتها', icon: Icons.remove_shopping_cart_outlined, children: [
                if (lostProducts.isEmpty) _empty,
                for (final p in lostProducts) _line(_t(p['label']), formatEgp(_n(p['value'])), sub: '${_n(p['carts']).toInt()} زائر سابها'),
              ]),
              _Section(title: 'العملاء قالوا إيه اللي وقفهم؟', hint: 'سؤال بيظهر في الموقع للي رجع من الدفع للسلة', icon: Icons.help_outline_rounded, children: [
                if (_l(x['leftReasons']).isEmpty) _empty,
                for (final r in _l(x['leftReasons'])) _line(_t(r['label']), '${_n(r['n']).toInt()} زائر'),
              ]),
              _Section(title: 'صفحة الدفع: بيقفوا عند إيه؟', hint: '${_n(fields['checkouts']).toInt()} دخلوا الدفع · ${_n(fields['ordered']).toInt()} طلبوا', icon: Icons.credit_card_outlined, children: [
                if (fieldItems.isEmpty) _empty,
                for (final f in fieldItems) _line(_t(f['label']), '${_n(f['leftHere']).toInt()} قفلوا عندها', sub: 'لمسوها ${_n(f['touched']).toInt()} · كتبوا ${_n(f['filled']).toInt()}'),
              ]),
              _Section(title: 'جايين منين؟', hint: 'المصدر ونسبة الشراء', icon: Icons.share_outlined, children: [
                if (sources.isEmpty) _empty,
                for (final s in sources) _line(visitSource(s['source']), '${_n(s['visits']).toInt()} زيارة', sub: 'سلة ${_n(s['cart']).toInt()} · طلب ${_n(s['ordered']).toInt()} · نسبة الشراء ${_pct(s['rate'])}'),
              ]),
              _Section(title: 'من أنهي محافظة؟', hint: govs.isEmpty ? '' : 'الأكتر: ${_t(govs.first['name'])}', icon: Icons.map_outlined, children: [
                if (govs.isEmpty) _empty,
                for (final g in govs.take(10)) _bar(_t(g['name']), _n(g['n']), govTop, '${_n(g['n']).toInt()}', color: kOrange, sub: _n(g['ordered']) > 0 ? 'طلبوا ${_n(g['ordered']).toInt()}' : null),
              ]),
            ],
          );
        },
      ),
    );
  }
}

/// The automatic «you left something in your cart» reminder: off until it is switched on here. Free phone notifications only.
class VisitorAutoPage extends StatefulWidget {
  const VisitorAutoPage({super.key});

  @override
  State<VisitorAutoPage> createState() => _VisitorAutoPageState();
}

class _VisitorAutoPageState extends State<VisitorAutoPage> {
  Map<String, dynamic>? _s;
  Object? _error;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final r = _m(await context.read<AdminRepository>().adminCall('GET', '/visitors/auto'));
      if (mounted) {
        setState(() {
          _s = r;
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  Future<void> _save(Map<String, dynamic> patch) async {
    final messenger = ScaffoldMessenger.of(context);
    final repo = context.read<AdminRepository>();
    setState(() => _busy = true);
    try {
      await repo.adminCall('PUT', '/visitors/auto', body: patch);
      await _load();
      messenger.showSnackBar(const SnackBar(content: Text('اتحفظ')));
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _number(String key, String title, num now, int min, int max, String unit) async {
    final messenger = ScaffoldMessenger.of(context);
    final c = TextEditingController(text: '${now.toInt()}');
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: Text(title),
        content: TextField(controller: c, autofocus: true, keyboardType: TextInputType.number, decoration: InputDecoration(suffixText: unit, helperText: 'من $min لـ $max')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('رجوع')),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(96, 44)), onPressed: () => Navigator.pop(d, true), child: const Text('احفظ')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    final v = int.tryParse(c.text.trim());
    if (v == null || v < min || v > max) {
      messenger.showSnackBar(SnackBar(content: Text('الرقم لازم يكون من $min لـ $max.')));
      return;
    }
    await _save({key: v});
  }

  Widget _row(String label, String value, VoidCallback onTap) => ListTile(
        contentPadding: EdgeInsets.zero,
        dense: true,
        title: Text(label, style: const TextStyle(fontSize: 13.5)),
        trailing: Row(mainAxisSize: MainAxisSize.min, children: [
          Text(value, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 13.5)),
          const SizedBox(width: 4),
          const Icon(Icons.edit_outlined, size: 16, color: kMuted),
        ]),
        onTap: _busy ? null : onTap,
      );

  Widget _card(List<Widget> children) => Container(
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.fromLTRB(14, 6, 14, 8),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
        child: Material(color: Colors.transparent, child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children)),
      );

  @override
  Widget build(BuildContext context) {
    final s = _s;
    if (s == null) return _error == null ? const LoadingView() : ErrorView(message: errorText(_error), onRetry: _load);
    final on = _n(s['auto_on']) == 1;
    final second = _n(s['auto2_on']) == 1;
    final kind = _t(s['auto2_kind']);
    return ListView(
      padding: const EdgeInsets.fromLTRB(12, 12, 12, 40),
      children: [
        const Padding(
          padding: EdgeInsets.fromLTRB(4, 0, 4, 10),
          child: Text('إشعار مجاني بيتبعت لوحده للي ساب سلته وكان مفعّل الإشعارات. مش واتساب، ومش بيتبعت لحد اشترى.', style: TextStyle(color: kMuted, fontSize: 12.5, height: 1.6)),
        ),
        _card([
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            value: on,
            onChanged: _busy ? null : (v) => _save({'auto_on': v}),
            title: const Text('ذكّره بسلته', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5)),
            subtitle: const Text('تذكير لطيف من غير خصم', style: TextStyle(fontSize: 12)),
          ),
          if (on) _row('يتبعت بعد', '${_n(s['auto1_min']).toInt()} دقيقة', () => _number('auto1_min', 'يتبعت بعد كام دقيقة؟', _n(s['auto1_min']), 20, 720, 'دقيقة')),
        ]),
        if (on)
          _card([
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              value: second,
              onChanged: _busy ? null : (v) => _save({'auto2_on': v}),
              title: const Text('لو لسه ماشتراش: ابعتله كود خصم', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5)),
              subtitle: const Text('الخصم ده بيتحسب من عمولتك', style: TextStyle(fontSize: 12)),
            ),
            if (second) ...[
              _row('يتبعت بعد', '${_n(s['auto2_hours']).toInt()} ساعة', () => _number('auto2_hours', 'بعد كام ساعة؟', _n(s['auto2_hours']), 6, 72, 'ساعة')),
              const SizedBox(height: 6),
              Wrap(spacing: 6, children: [
                for (final k in const [('percentage', 'نسبة ٪'), ('fixed', 'مبلغ'), ('free_shipping', 'شحن مجاني')])
                  ChoiceChip(
                    showCheckmark: false,
                    label: Text(k.$2),
                    selected: kind == k.$1,
                    // a percentage and an amount are different numbers: start from a safe one when the kind changes
                    onSelected: _busy || kind == k.$1 ? null : (_) => _save({'auto2_kind': k.$1, 'auto2_value': k.$1 == 'fixed' ? 50 : 10}),
                  ),
              ]),
              if (kind != 'free_shipping')
                _row('قيمة الخصم', kind == 'fixed' ? formatEgp(_n(s['auto2_value'])) : '${_n(s['auto2_value']).toInt()}٪', () => _number('auto2_value', 'قيمة الخصم', _n(s['auto2_value']), 1, kind == 'fixed' ? 5000 : 90, kind == 'fixed' ? 'ج.م' : '٪')),
              _row('الكود صالح', '${_n(s['auto2_days']).toInt()} يوم', () => _number('auto2_days', 'صالح كام يوم؟', _n(s['auto2_days']), 1, 30, 'يوم')),
            ],
          ]),
      ],
    );
  }
}
