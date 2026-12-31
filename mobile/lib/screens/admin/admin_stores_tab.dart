import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../models/admin_extra.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';
import 'admin_store_hub.dart';

Widget _statusTag(String text, Color c) => Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(color: c.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(8)),
      child: Text(text, style: TextStyle(color: c, fontSize: 11.5, fontWeight: FontWeight.w800)),
    );

const _flagLabels = <String, (String, Color)>{
  'overdue': ('طلبات متأخرة', kSale),
  'slow': ('بطيء في التأكيد', kOrangeInk),
  'cancels': ('إلغاءات كتير', kSale),
  'quiet': ('من غير طلبات', kMuted),
};

final _filters = <String, (String, bool Function(AdminStoreRow))>{
  'all': ('الكل', (_) => true),
  'attention': ('محتاج متابعة', (s) => s.flags.any((f) => f != 'quiet')),
  'quiet': ('من غير طلبات', (s) => s.flags.contains('quiet')),
  'hidden': ('مخفي', (s) => s.hidden),
  'waiting': ('مستني الموافقة', (s) => s.status == 'pending' || s.status == 'rejected'),
  'stopped': ('موقوف', (s) => s.status == 'suspended'),
  'featured': ('مميز', (s) => s.featured),
};

/// The platform's shops: sales, cancellations, speed of confirmation and who needs attention.
class AdminStoresTab extends StatefulWidget {
  const AdminStoresTab({super.key});

  @override
  State<AdminStoresTab> createState() => _AdminStoresTabState();
}

class _AdminStoresTabState extends State<AdminStoresTab> {
  int _days = 30;
  String _term = '';
  String _filter = 'all';
  late Future<AdminStoresReport> _future = _load();
  final _sel = <String>{};
  bool _busy = false;

  void _toggle(String slug) => setState(() => _sel.contains(slug) ? _sel.remove(slug) : _sel.add(slug));

  Future<void> _bulk(String action, String done, {num? rate, bool confirm = false}) async {
    if (confirm) {
      final ok = await showDialog<bool>(
        context: context,
        builder: (d) => AlertDialog(
          title: Text('$done؟'),
          content: Text('هيتطبّق على ${_sel.length} محل.'),
          actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')), FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('تمام'))],
        ),
      );
      if (ok != true || !mounted) return;
    }
    setState(() => _busy = true);
    try {
      final r = await context.read<AdminRepository>().bulkStores(_sel.toList(), action, rate: rate);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$done (${r['done'] ?? _sel.length} محل)')));
      setState(_sel.clear);
      _refresh();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _rate() async {
    final c = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: Text('عمولة ${_sel.length} محل'),
        content: TextField(controller: c, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'النسبة % (فاضي = العامة)')),
        actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')), FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('طبّق'))],
      ),
    );
    if (ok != true || !mounted) return;
    final raw = c.text.trim();
    final v = raw.isEmpty ? null : num.tryParse(raw);
    if (raw.isNotEmpty && (v == null || v < 0 || v > 100)) return;
    await _bulk('commission', 'اتحفظت العمولة', rate: v);
  }

  Widget _bar() => Material(
        elevation: 8,
        color: Colors.white,
        child: SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(8, 6, 8, 6),
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              Row(children: [
                IconButton(onPressed: () => setState(_sel.clear), icon: const Icon(Icons.close)),
                Expanded(child: Text('${_sel.length} محل متحدد', style: const TextStyle(fontWeight: FontWeight.w800))),
              ]),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(children: [
                  for (final a in <(String, VoidCallback)>[
                    ('إظهار', () => _bulk('show', 'اتظهروا')),
                    ('إخفاء', () => _bulk('hide', 'اتخفّوا')),
                    ('تمييز', () => _bulk('feature', 'اتميّزوا')),
                    ('شيل التمييز', () => _bulk('unfeature', 'اتشال التمييز')),
                    ('تفعيل', () => _bulk('activate', 'اتفعّلوا')),
                    ('إيقاف', () => _bulk('suspend', 'اتوقفوا', confirm: true)),
                    ('عمولة', _rate),
                  ])
                    Padding(padding: const EdgeInsets.symmetric(horizontal: 4), child: OutlinedButton(onPressed: _busy ? null : a.$2, child: Text(a.$1))),
                ]),
              ),
            ]),
          ),
        ),
      );

  bool _shown(AdminStoreRow s) => (_filters[_filter] ?? _filters['all']!).$2(s) && (_term.isEmpty || '${s.name} ${s.owner} ${s.phone} ${s.slug}'.toLowerCase().contains(_term));

  /// Something changed inside the shop's sheet: new numbers without the list blinking.
  Future<void> _reload() async {
    try {
      final next = await _load();
      if (mounted) setState(() { _future = Future.value(next); });
    } catch (_) {
      // pull to refresh still works
    }
  }

  Future<AdminStoresReport> _load() => context.read<AdminRepository>().storesReport(days: _days);

  Future<void> _refresh() async {
    final next = _load();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    return Stack(children: [
      Positioned.fill(child: RefreshIndicator(
      onRefresh: _refresh,
      child: FutureBuilder<AdminStoresReport>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done && !snap.hasData) return scrollableState(context, const LoadingView());
          if (snap.hasError) return scrollableState(context, ErrorView(message: errorText(snap.error), onRetry: _refresh));
          final r = snap.requireData;
          return ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.all(12),
            children: [
              Row(
                children: [
                  for (final d in const [7, 30, 90])
                    Padding(
                      padding: const EdgeInsets.only(left: 8),
                      child: ChoiceChip(
                        label: Text('$d يوم'),
                        selected: _days == d,
                        onSelected: (_) {
                          setState(() => _days = d);
                          _refresh();
                        },
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  _Kpi('الطلبات', '${r.orders}'),
                  _Kpi('المبيعات', formatEgp(r.revenue)),
                  _Kpi('الإلغاء', '${r.cancelRate}%'),
                  _Kpi('محتاج متابعة', '${r.needAttention}', alert: r.needAttention > 0),
                ],
              ),
              const SizedBox(height: 12),
              TextField(
                decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'دوّر باسم المحل أو صاحبه أو رقمه', isDense: true),
                onChanged: (v) => setState(() => _term = v.trim().toLowerCase()),
              ),
              const SizedBox(height: 12),
              SizedBox(
                height: 44,
                child: ListView(scrollDirection: Axis.horizontal, children: [
                  for (final e in _filters.entries)
                    Padding(
                      padding: const EdgeInsetsDirectional.only(end: 6),
                      child: ChoiceChip(showCheckmark: false, label: Text('${e.value.$1} (${r.items.where(e.value.$2).length})'), selected: _filter == e.key, onSelected: (_) => setState(() => _filter = e.key)),
                    ),
                ]),
              ),
              const SizedBox(height: 8),
              if (!r.items.any(_shown)) const Padding(padding: EdgeInsets.all(28), child: Center(child: Text('مفيش محلات بالفلتر ده.', style: TextStyle(color: kMuted)))),
              for (final s in r.items.where(_shown))
                _StoreCard(
                  store: s,
                  selected: _sel.contains(s.slug),
                  onLongPress: () => _toggle(s.slug),
                  onTap: () => _sel.isEmpty ? showStoreHub(context, s, days: _days, onChanged: _reload) : _toggle(s.slug),
                ),
              if (_sel.isNotEmpty) const SizedBox(height: 110),
            ],
          );
        },
      ),
    )),
      if (_sel.isNotEmpty) Positioned(bottom: 0, left: 0, right: 0, child: _bar()),
    ]);
  }
}

class _Kpi extends StatelessWidget {
  const _Kpi(this.label, this.value, {this.alert = false});

  final String label;
  final String value;
  final bool alert;

  @override
  Widget build(BuildContext context) => Expanded(
        child: Container(
          margin: const EdgeInsets.symmetric(horizontal: 3),
          padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 6),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
          child: Column(
            children: [
              FittedBox(child: Text(value, style: TextStyle(fontWeight: FontWeight.w900, fontSize: 15, color: alert ? kSale : kNavy))),
              const SizedBox(height: 2),
              Text(label, textAlign: TextAlign.center, style: const TextStyle(color: kMuted, fontSize: 11)),
            ],
          ),
        ),
      );
}

/// One shop in two lines; tap opens everything about it.
class _StoreCard extends StatelessWidget {
  const _StoreCard({required this.store, required this.selected, required this.onLongPress, required this.onTap});

  final AdminStoreRow store;
  final bool selected;
  final VoidCallback onLongPress;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final s = store;
    final tags = <Widget>[
      if (s.status == 'pending') _statusTag('مستني الموافقة', kOrangeInk),
      if (s.status == 'suspended') _statusTag('موقوف', kSale),
      if (s.status == 'rejected') _statusTag('طلبه محتاج تعديل', kSale),
      if (s.hidden) _statusTag('مخفي', kMuted),
      for (final f in s.flags)
        if (_flagLabels[f] != null) _statusTag(f == 'overdue' ? '${s.overdue} متأخر' : _flagLabels[f]!.$1, _flagLabels[f]!.$2),
      if (s.commissionRate != null) _statusTag('عمولة ${s.commissionRate}%', kNavy),
    ];
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Material(
        color: selected ? const Color(0xFFFFF1E8) : Colors.white,
        clipBehavior: Clip.antiAlias,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: BorderSide(color: selected ? kOrange : kLine, width: selected ? 1.6 : 1)),
        child: InkWell(
          onTap: onTap,
          onLongPress: onLongPress,
          child: Padding(
            padding: const EdgeInsets.all(11),
            child: Row(children: [
              Container(
                width: 44,
                height: 44,
                alignment: Alignment.center,
                decoration: BoxDecoration(color: selected ? kOrange : kNavy, borderRadius: BorderRadius.circular(14)),
                child: selected ? const Icon(Icons.check_rounded, color: Colors.white) : Text(s.name.replaceAll(RegExp(r'\s+'), '').characters.take(2).toString(), style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 15)),
              ),
              const SizedBox(width: 11),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Flexible(child: Text(s.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5, color: kNavy))),
                    if (s.featured) const Padding(padding: EdgeInsetsDirectional.only(start: 5), child: Icon(Icons.star_rounded, size: 17, color: kOrange, semanticLabel: 'مميز')),
                  ]),
                  Text('${s.orders} طلب · إلغاء ${s.cancelRate}%${s.confirmMinutes == null ? '' : ' · تأكيد ${s.confirmMinutes} د'}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 12)),
                  if (tags.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 5), child: Wrap(spacing: 5, runSpacing: 4, children: tags)),
                ]),
              ),
              const SizedBox(width: 8),
              Text(formatEgp(s.revenue), style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 13.5)),
              const Icon(Icons.chevron_right_rounded, color: kMuted, size: 20),
            ]),
          ),
        ),
      ),
    );
  }
}
