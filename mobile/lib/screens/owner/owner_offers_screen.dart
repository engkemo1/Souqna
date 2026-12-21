import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';

/// The store's own coupons: create, switch on/off, delete.
class OwnerOffersScreen extends StatefulWidget {
  const OwnerOffersScreen({super.key});

  @override
  State<OwnerOffersScreen> createState() => _OwnerOffersScreenState();
}

class _OwnerOffersScreenState extends State<OwnerOffersScreen> {
  late Future<List<Map<String, dynamic>>> _future = context.read<Repository>().ownerOffers();

  Future<void> _refresh() async {
    final next = context.read<Repository>().ownerOffers();
    setState(() => _future = next);
    try {
      await next;
    } catch (_) {}
  }

  void _say(Object e) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));

  String _label(Map<String, dynamic> o) {
    final v = o['value'];
    switch (o['type']) {
      case 'percentage':
        return 'خصم $v٪';
      case 'fixed':
        return 'خصم $v ج.م';
      default:
        return 'شحن مجاني';
    }
  }

  Future<void> _create() async {
    final made = await showModalBottomSheet<bool>(context: context, isScrollControlled: true, showDragHandle: true, builder: (_) => const _NewOfferSheet());
    if (made == true) _refresh();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'العروض والكوبونات'),
      floatingActionButton: FloatingActionButton.extended(
        backgroundColor: kOrange,
        foregroundColor: Colors.white,
        onPressed: _create,
        icon: const Icon(LucideIcons.plus),
        label: const Text('كوبون جديد'),
      ),
      body: FutureBuilder<List<Map<String, dynamic>>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
          final items = snap.requireData;
          if (items.isEmpty) return const EmptyState(icon: Icons.local_offer_outlined, title: 'مفيش كوبونات', body: 'اعمل كوبون خصم لعملاءك واضغط «كوبون جديد».');
          return RefreshIndicator(
            onRefresh: _refresh,
            child: ListView.separated(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(14, 14, 14, 100),
              itemCount: items.length,
              separatorBuilder: (_, __) => const SizedBox(height: 10),
              itemBuilder: (context, i) {
                final o = items[i];
                final title = o['title'] is Map ? ((o['title'] as Map)['ar'] ?? '').toString() : '';
                final on = o['active'] == true;
                return Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
                  child: Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                        decoration: BoxDecoration(color: const Color(0xFFFFF4EC), borderRadius: BorderRadius.circular(12), border: Border.all(color: kOrange)),
                        child: Text('${o['code']}', style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, letterSpacing: 1.2)),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(_label(o), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: kNavy)),
                            if (title.isNotEmpty) Text(title, style: const TextStyle(color: kMuted, fontSize: 12.5)),
                            Text('اتستخدم ${o['usageCount'] ?? 0} مرة${o['minSubtotal'] != null && (o['minSubtotal'] as num) > 0 ? ' · من ${o['minSubtotal']} ج.م' : ''}', style: const TextStyle(color: kMuted, fontSize: 12)),
                          ],
                        ),
                      ),
                      Switch(
                        value: on,
                        activeThumbColor: kOrange,
                        onChanged: (v) async {
                          try {
                            await context.read<Repository>().setOwnerOfferActive((o['id'] as num).toInt(), v);
                            _refresh();
                          } catch (e) {
                            if (mounted) _say(e);
                          }
                        },
                      ),
                      IconButton(
                        icon: const Icon(LucideIcons.trash2, size: 19, color: kSale),
                        onPressed: () async {
                          final repo = context.read<Repository>();
                          final ok = await showDialog<bool>(
                            context: context,
                            builder: (d) => AlertDialog(
                              title: const Text('مسح الكوبون؟'),
                              content: Text('هيتمسح ${o['code']} نهائي.'),
                              actions: [
                                TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')),
                                TextButton(onPressed: () => Navigator.pop(d, true), child: const Text('امسح')),
                              ],
                            ),
                          );
                          if (ok != true || !mounted) return;
                          try {
                            await repo.deleteOwnerOffer((o['id'] as num).toInt());
                            _refresh();
                          } catch (e) {
                            if (mounted) _say(e);
                          }
                        },
                      ),
                    ],
                  ),
                );
              },
            ),
          );
        },
      ),
    );
  }
}

class _NewOfferSheet extends StatefulWidget {
  const _NewOfferSheet();

  @override
  State<_NewOfferSheet> createState() => _NewOfferSheetState();
}

class _NewOfferSheetState extends State<_NewOfferSheet> {
  final _code = TextEditingController();
  final _title = TextEditingController();
  final _value = TextEditingController();
  final _min = TextEditingController();
  String _type = 'percentage';
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _code.dispose();
    _title.dispose();
    _value.dispose();
    _min.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final code = _code.text.trim().toUpperCase();
    final title = _title.text.trim();
    final value = int.tryParse(_value.text.trim()) ?? 0;
    if (!RegExp(r'^[A-Z0-9_-]{3,20}$').hasMatch(code)) return setState(() => _error = 'الكود حروف إنجليزي وأرقام من 3 لـ 20.');
    if (title.length < 2) return setState(() => _error = 'اكتب اسم للعرض.');
    if (_type == 'percentage' && (value < 1 || value > 90)) return setState(() => _error = 'النسبة من 1 لـ 90.');
    if (_type == 'fixed' && value < 1) return setState(() => _error = 'اكتب قيمة الخصم.');
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await context.read<Repository>().createOwnerOffer({
        'type': _type,
        'code': code,
        'title_ar': title,
        'title_en': title,
        'value': _type == 'free_shipping' ? 0 : value,
        'min_subtotal': int.tryParse(_min.text.trim()) ?? 0,
        'active': true,
      });
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      final t = errorText(e);
      if (mounted) setState(() => _error = t.contains('code_taken') ? 'الكود ده مستخدم قبل كده.' : t);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 4, 20, MediaQuery.of(context).viewInsets.bottom + 20),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text('كوبون جديد', style: TextStyle(fontSize: 19, fontWeight: FontWeight.w900, color: kNavy)),
            const SizedBox(height: 14),
            SegmentedButton<String>(
              segments: const [
                ButtonSegment(value: 'percentage', label: Text('نسبة ٪')),
                ButtonSegment(value: 'fixed', label: Text('مبلغ')),
                ButtonSegment(value: 'free_shipping', label: Text('شحن مجاني')),
              ],
              selected: {_type},
              onSelectionChanged: (s) => setState(() => _type = s.first),
            ),
            const SizedBox(height: 12),
            TextField(controller: _code, textCapitalization: TextCapitalization.characters, textDirection: TextDirection.ltr, decoration: const InputDecoration(labelText: 'الكود (مثال: SALE10)')),
            const SizedBox(height: 10),
            TextField(controller: _title, decoration: const InputDecoration(labelText: 'اسم العرض')),
            if (_type != 'free_shipping') ...[
              const SizedBox(height: 10),
              TextField(controller: _value, keyboardType: TextInputType.number, decoration: InputDecoration(labelText: _type == 'percentage' ? 'نسبة الخصم' : 'قيمة الخصم بالجنيه')),
            ],
            const SizedBox(height: 10),
            TextField(controller: _min, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'أقل قيمة للطلب (اختياري)')),
            if (_error != null) Padding(padding: const EdgeInsets.only(top: 10), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w600))),
            const SizedBox(height: 16),
            FilledButton(onPressed: _busy ? null : _save, style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)), child: Text(_busy ? 'بيتحفظ…' : 'حفظ الكوبون')),
          ],
        ),
      ),
    );
  }
}
