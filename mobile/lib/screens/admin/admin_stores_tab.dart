import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../models/admin_extra.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';
import 'admin_products_screen.dart';
import 'admin_store_edit_screen.dart';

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

/// The platform's shops: sales, cancellations, speed of confirmation and who needs attention.
class AdminStoresTab extends StatefulWidget {
  const AdminStoresTab({super.key});

  @override
  State<AdminStoresTab> createState() => _AdminStoresTabState();
}

class _AdminStoresTabState extends State<AdminStoresTab> {
  int _days = 30;
  String _term = '';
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

  Future<AdminStoresReport> _load() => context.read<AdminRepository>().storesReport(days: _days);

  Future<void> _refresh() async {
    final next = _load();
    setState(() => _future = next);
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
          if (snap.connectionState != ConnectionState.done) return scrollableState(context, const LoadingView());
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
              for (final s in r.items.where((s) => _term.isEmpty || '${s.name} ${s.owner} ${s.phone} ${s.slug}'.toLowerCase().contains(_term))) _StoreCard(store: s, selected: _sel.contains(s.slug), onLongPress: () => _toggle(s.slug), onTap: _sel.isEmpty ? null : () => _toggle(s.slug)),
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

class _StoreCard extends StatelessWidget {
  const _StoreCard({required this.store, this.selected = false, this.onLongPress, this.onTap});

  final AdminStoreRow store;
  final bool selected;
  final VoidCallback? onLongPress;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final s = store;
    return GestureDetector(
      onLongPress: onLongPress,
      onTap: onTap,
      child: Container(
        margin: const EdgeInsets.only(bottom: 12),
        decoration: BoxDecoration(color: selected ? const Color(0xFFFFF1E8) : Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: selected ? kOrange : kLine, width: selected ? 2 : 1)),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 14, 10, 10),
              child: Row(
                children: [
                  Container(
                    width: 44,
                    height: 44,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(color: kNavy, borderRadius: BorderRadius.circular(14)),
                    child: Text(s.name.replaceAll(RegExp(r'\s+'), '').characters.take(2).toString(), style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 16)),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(s.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kNavy)),
                        const SizedBox(height: 2),
                        Text([if (s.owner.isNotEmpty) s.owner, if (s.phone.isNotEmpty) s.phone].join(' · '), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 12.5)),
                      ],
                    ),
                  ),
                  if (s.phone.isNotEmpty) IconButton(visualDensity: VisualDensity.compact, tooltip: 'اتصل', onPressed: () => openAppLink(context, 'tel:${s.phone}', external: true), icon: const Icon(Icons.phone_outlined, size: 21, color: kNavy)),
                  if (s.phone.isNotEmpty) IconButton(visualDensity: VisualDensity.compact, tooltip: 'واتساب', onPressed: () => openAppLink(context, 'https://wa.me/2${s.phone}', external: true), icon: const Icon(Icons.chat_outlined, size: 21, color: kOk)),
                ],
              ),
            ),
            if (s.status != 'active' || s.hidden || s.featured || s.commissionRate != null)
              Padding(
                padding: const EdgeInsets.fromLTRB(14, 0, 14, 8),
                child: Wrap(spacing: 6, runSpacing: 4, children: [
                  if (s.status == 'pending') _statusTag('مستني الموافقة', const Color(0xFFE8590C)),
                  if (s.status == 'suspended') _statusTag('موقوف', const Color(0xFFD63031)),
                  if (s.status == 'rejected') _statusTag('مرفوض', const Color(0xFFD63031)),
                  if (s.hidden) _statusTag('مخفي عن الزباين', kMuted),
                  if (s.featured) _statusTag('مميز', const Color(0xFF2F9E44)),
                  if (s.commissionRate != null) _statusTag('عمولة خاصة ${s.commissionRate}%', kNavy),
                ]),
              ),
            Container(
              margin: const EdgeInsets.symmetric(horizontal: 12),
              padding: const EdgeInsets.symmetric(vertical: 10),
              decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(14)),
              child: Row(
                children: [
                  _Stat('${s.orders}', 'طلب'),
                  _Stat(formatEgp(s.revenue), 'مبيعات'),
                  _Stat('${s.cancelRate}%', 'إلغاء'),
                  _Stat(s.confirmMinutes == null ? '-' : '${s.confirmMinutes} د', 'تأكيد'),
                ],
              ),
            ),
            if (s.flags.isNotEmpty)
              Padding(
                padding: const EdgeInsets.fromLTRB(14, 10, 14, 0),
                child: Wrap(
                  spacing: 6,
                  runSpacing: 4,
                  children: [
                    for (final f in s.flags)
                      if (_flagLabels[f] != null)
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                          decoration: BoxDecoration(color: _flagLabels[f]!.$2.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(8)),
                          child: Text(f == 'overdue' ? '${_flagLabels[f]!.$1} (${s.overdue})' : _flagLabels[f]!.$1, style: TextStyle(color: _flagLabels[f]!.$2, fontSize: 11.5, fontWeight: FontWeight.w800)),
                        ),
                  ],
                ),
              ),
            Padding(
              padding: const EdgeInsets.all(10),
              child: Row(
                children: [
                  Expanded(child: OutlinedButton.icon(onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => AdminStoreProductsScreen(slug: s.slug, name: s.name))), icon: const Icon(Icons.inventory_2_outlined, size: 18), label: const Text('المنتجات'))),
                  const SizedBox(width: 8),
                  Expanded(child: FilledButton.icon(onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => AdminStoreEditScreen(slug: s.slug))), icon: const Icon(Icons.edit_outlined, size: 18), label: const Text('تعديل المحل'))),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Stat extends StatelessWidget {
  const _Stat(this.value, this.label);

  final String value;
  final String label;

  @override
  Widget build(BuildContext context) => Expanded(
        child: Column(
          children: [
            FittedBox(child: Text(value, style: const TextStyle(fontWeight: FontWeight.w800))),
            Text(label, style: const TextStyle(color: kMuted, fontSize: 11.5)),
          ],
        ),
      );
}
