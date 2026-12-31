import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';

import '../../data/repository.dart';
import '../../models/owner_catalog.dart';
import '../../theme.dart';
import '../../util/size_label.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/net_image.dart';
import '../../widgets/order_item_photo.dart';
import 'edit_product_screen.dart';

/// «النواقص»: what ran out or is about to, ordered by how fast it sells, ready to send to the supplier.
class OwnerRestockScreen extends StatefulWidget {
  const OwnerRestockScreen({super.key});

  @override
  State<OwnerRestockScreen> createState() => _OwnerRestockScreenState();
}

class _OwnerRestockScreenState extends State<OwnerRestockScreen> {
  late Future<List<RestockItem>> _future = context.read<Repository>().ownerRestock();
  String _tab = 'all';

  Future<void> _reload() async {
    final next = context.read<Repository>().ownerRestock();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  static bool _in(RestockItem p, String tab) => tab == 'all' || (tab == 'selling' ? p.sold30 > 0 : p.state == tab);

  Future<void> _share(List<RestockItem> list) async {
    final lines = [
      for (final p in list.take(60)) '- ${p.name}${p.sku.isEmpty ? '' : ' (${p.sku})'}: ${p.suggest}${p.missing.isEmpty ? '' : ' [${p.missing.map(_variantName).join('، ')}]'}',
    ];
    await Share.share(['طلب بضاعة:', ...lines].join('\n'));
  }

  Future<void> _quantity(RestockItem p) async {
    final saved = await showModalBottomSheet<bool>(context: context, isScrollControlled: true, showDragHandle: true, builder: (_) => _QuantitySheet(item: p));
    if (saved != true || !mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('اتحدّث المخزون')));
    await _reload();
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<RestockItem>>(
      future: _future,
      builder: (context, snap) {
        final all = snap.data ?? const <RestockItem>[];
        final list = all.where((p) => _in(p, _tab)).toList();
        return Scaffold(
          appBar: navyAppBar(title: 'النواقص', subtitle: 'الأسرع بيعًا في الأول', actions: [
            if (list.isNotEmpty) IconButton(tooltip: 'ابعت القايمة للمورد', onPressed: () => _share(list), icon: const Icon(Icons.ios_share_rounded)),
          ]),
          body: snap.connectionState != ConnectionState.done && all.isEmpty
              ? const LoadingView()
              : snap.hasError
                  ? ErrorView(message: errorText(snap.error), onRetry: _reload)
                  : all.isEmpty
                      ? const EmptyState(icon: Icons.inventory_2_outlined, title: 'مفيش نواقص', body: 'كل منتجاتك ومقاساتها متوفرة.')
                      : RefreshIndicator(
                          onRefresh: _reload,
                          child: ListView(
                            physics: const AlwaysScrollableScrollPhysics(),
                            padding: const EdgeInsets.fromLTRB(12, 12, 12, 40),
                            children: [
                              SingleChildScrollView(
                                scrollDirection: Axis.horizontal,
                                child: Row(children: [
                                  for (final t in const [('all', 'الكل'), ('selling', 'بيتباع'), ('out', 'خلص'), ('low', 'قرّب يخلص'), ('sizes', 'مقاسات ناقصة')])
                                    Padding(
                                      padding: const EdgeInsetsDirectional.only(end: 8),
                                      child: ChoiceChip(label: Text('${t.$2} (${all.where((p) => _in(p, t.$1)).length})'), selected: _tab == t.$1, onSelected: (_) => setState(() => _tab = t.$1)),
                                    ),
                                ]),
                              ),
                              const SizedBox(height: 10),
                              for (final p in list) _row(p),
                              if (list.isEmpty) const Padding(padding: EdgeInsets.all(30), child: Center(child: Text('مفيش حاجة في الفلتر ده', style: TextStyle(color: kMuted)))),
                              const Padding(
                                padding: EdgeInsets.all(6),
                                child: Text('«هات» رقم تقريبي من مبيعات آخر 30 يوم، راجعه قبل ما تطلب.', style: TextStyle(color: kMuted, fontSize: 12)),
                              ),
                            ],
                          ),
                        ),
        );
      },
    );
  }

  Widget _row(RestockItem p) {
    final out = p.state == 'out';
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
      child: Column(children: [
        InkWell(
          onTap: () => Navigator.of(context).push(MaterialPageRoute<bool>(builder: (_) => EditProductScreen(productId: p.id))),
          child: Row(children: [
            ClipRRect(borderRadius: BorderRadius.circular(12), child: SizedBox(width: 56, height: 70, child: NetImage(url: p.image?.url(preferred: 'thumb')))),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(p.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                const SizedBox(height: 4),
                Wrap(spacing: 8, runSpacing: 2, children: [
                  Text(out ? 'خلص' : p.state == 'low' ? 'باقي ${p.stock}' : 'مقاسات خلصت', style: TextStyle(color: out ? kSale : kOrangeInk, fontWeight: FontWeight.w800, fontSize: 12.5)),
                  Text(p.sold30 > 0 ? 'اتباع ${p.sold30} في 30 يوم' : 'متباعش في 30 يوم', style: const TextStyle(color: kMuted, fontSize: 12.5)),
                ]),
                if (p.missing.isNotEmpty) Text('ناقص: ${p.missing.map(_variantName).join('، ')}', maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kSale, fontSize: 12)),
              ]),
            ),
            const SizedBox(width: 8),
            Column(children: [
              const Text('هات', style: TextStyle(color: kMuted, fontSize: 11.5)),
              Text('${p.suggest}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 18, color: kNavy)),
            ]),
          ]),
        ),
        const SizedBox(height: 8),
        OutlinedButton(
          style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(42)),
          onPressed: () => _quantity(p),
          child: const Text('وصلت؟ عدّل الكمية'),
        ),
      ]),
    );
  }
}

String _variantName(RestockVariant v) {
  final color = v.colorName.isNotEmpty ? v.colorName : (orderColorText(v.color, null) ?? '');
  final text = [color, if (v.size.isNotEmpty) sizeLabel(v.size)].where((x) => x.isNotEmpty).join(' ');
  return text.isEmpty ? 'قطعة' : text;
}

/// New quantities typed right when the goods arrive.
class _QuantitySheet extends StatefulWidget {
  const _QuantitySheet({required this.item});

  final RestockItem item;

  @override
  State<_QuantitySheet> createState() => _QuantitySheetState();
}

class _QuantitySheetState extends State<_QuantitySheet> {
  late final Map<int, TextEditingController> _qty = {
    if (widget.item.variants.isEmpty) 0: TextEditingController(text: '${widget.item.stock < 0 ? 0 : widget.item.stock}'),
    for (final v in widget.item.variants) v.id: TextEditingController(text: '${v.stock}'),
  };
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    for (final c in _qty.values) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    final repo = context.read<Repository>();
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      if (widget.item.variants.isEmpty) {
        await repo.updateOwnerProduct(widget.item.id, {'stock': int.tryParse(_qty[0]!.text) ?? 0});
      } else {
        for (final v in widget.item.variants) {
          final n = int.tryParse(_qty[v.id]!.text) ?? v.stock;
          if (n != v.stock) await repo.setVariantStock(v.id, n);
        }
      }
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = errorText(e);
        });
      }
    }
  }

  Widget _line(String label, TextEditingController c, {String? color}) {
    void step(int d) => setState(() => c.text = '${((int.tryParse(c.text) ?? 0) + d).clamp(0, 9999)}');
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(children: [
        if (color != null) ...[OrderColorDot(color, size: 16), const SizedBox(width: 8)],
        Expanded(child: Text(label, style: const TextStyle(fontWeight: FontWeight.w600))),
        IconButton(onPressed: () => step(-1), icon: const Icon(Icons.remove_circle_outline)),
        SizedBox(width: 62, child: TextField(controller: c, keyboardType: TextInputType.number, textAlign: TextAlign.center, decoration: const InputDecoration(isDense: true, contentPadding: EdgeInsets.symmetric(vertical: 10)))),
        IconButton(onPressed: () => step(1), icon: const Icon(Icons.add_circle_outline)),
      ]),
    );
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.viewInsetsOf(context).bottom),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text(widget.item.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: kNavy)),
          const Text('اكتب الكمية الموجودة دلوقتي', style: TextStyle(color: kMuted, fontSize: 12.5)),
          const SizedBox(height: 8),
          if (widget.item.variants.isEmpty) _line('الكمية', _qty[0]!),
          for (final v in widget.item.variants) _line(_variantName(v), _qty[v.id]!, color: v.color),
          if (_error != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(_error!, style: const TextStyle(color: kSale))),
          const SizedBox(height: 12),
          FilledButton(onPressed: _busy ? null : _save, child: Text(_busy ? 'بيتحفظ…' : 'احفظ')),
        ]),
      ),
    );
  }
}
