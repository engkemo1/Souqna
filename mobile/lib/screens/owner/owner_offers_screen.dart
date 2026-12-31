import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/pick.dart';

/// The store's own coupons: create, edit, switch on/off, delete.
class OwnerOffersScreen extends StatefulWidget {
  const OwnerOffersScreen({super.key});

  @override
  State<OwnerOffersScreen> createState() => _OwnerOffersScreenState();
}

class _OwnerOffersScreenState extends State<OwnerOffersScreen> with PickMany {
  late Future<List<Map<String, dynamic>>> _future = context.read<Repository>().ownerOffers();

  Future<void> _refresh() async {
    final next = context.read<Repository>().ownerOffers();
    setState(() {
      _future = next;
    });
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

  Future<void> _create([Map<String, dynamic>? offer]) async {
    final made = await showModalBottomSheet<bool>(context: context, isScrollControlled: true, showDragHandle: true, builder: (_) => _NewOfferSheet(offer: offer));
    if (made == true) _refresh();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'العروض والكوبونات'),
      floatingActionButton: picking ? null : FloatingActionButton.extended(
        backgroundColor: kOrange,
        foregroundColor: Colors.white,
        onPressed: () => _create(),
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
          final repo = context.read<Repository>();
          int idOf(Map<String, dynamic> o) => (o['id'] as num).toInt();
          return withPickBar<Map<String, dynamic>>(
            items: items,
            idOf: idOf,
            onDone: _refresh,
            actions: [
              PickAction(label: 'تفعيل', icon: Icons.play_arrow_outlined, only: (o) => o['active'] != true, run: (o, _) => repo.setOwnerOfferActive(idOf(o), true), done: 'اتفعّلوا'),
              PickAction(label: 'إيقاف', icon: Icons.pause_outlined, only: (o) => o['active'] == true, run: (o, _) => repo.setOwnerOfferActive(idOf(o), false), done: 'اتوقفوا'),
              PickAction(label: 'مسح', icon: Icons.delete_outline, danger: true, run: (o, _) => repo.deleteOwnerOffer(idOf(o)), done: 'اتمسحوا'),
            ],
            child: RefreshIndicator(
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
                  padding: const EdgeInsetsDirectional.fromSTEB(6, 12, 8, 12),
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
                  child: Row(
                    children: [
                      pickBox(idOf(o)),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                              decoration: BoxDecoration(color: const Color(0xFFFFF4EC), borderRadius: BorderRadius.circular(12), border: Border.all(color: kOrange)),
                              child: Text('${o['code']}', style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, letterSpacing: 1.2)),
                            ),
                            const SizedBox(height: 6),
                            Text(_label(o), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: kNavy)),
                            if (title.isNotEmpty) Text(title, style: const TextStyle(color: kMuted, fontSize: 12.5)),
                            Text('اتستخدم ${o['usageCount'] ?? 0} مرة${o['minSubtotal'] != null && (o['minSubtotal'] as num) > 0 ? ' · من ${o['minSubtotal']} ج.م' : ''}', style: const TextStyle(color: kMuted, fontSize: 12)),
                            if (o['sales'] is Map && ((o['sales'] as Map)['orders'] as num? ?? 0) > 0)
                              Text('جاب ${formatEgp((o['sales'] as Map)['sales'] as num? ?? 0)} من ${(o['sales'] as Map)['orders']} طلب', style: const TextStyle(color: kOk, fontSize: 12, fontWeight: FontWeight.w800)),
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
                        icon: const Icon(LucideIcons.pencil, size: 19, color: kNavy),
                        tooltip: 'تعديل',
                        onPressed: () => _create(o),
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
            ),
          );
        },
      ),
    );
  }
}

class _NewOfferSheet extends StatefulWidget {
  const _NewOfferSheet({this.offer});

  /// When set, the sheet edits this coupon instead of creating one.
  final Map<String, dynamic>? offer;

  @override
  State<_NewOfferSheet> createState() => _NewOfferSheetState();
}

class _NewOfferSheetState extends State<_NewOfferSheet> {
  final _code = TextEditingController();
  final _title = TextEditingController();
  final _value = TextEditingController();
  final _min = TextEditingController();
  final _limit = TextEditingController();
  String _type = 'percentage';
  DateTime? _from;
  DateTime? _to;
  bool _active = true;
  bool _busy = false;
  String? _error;

  bool get _editing => widget.offer != null;

  @override
  void initState() {
    super.initState();
    final o = widget.offer;
    if (o == null) return;
    _type = '${o['type']}';
    _code.text = '${o['code'] ?? ''}';
    _title.text = o['title'] is Map ? ((o['title'] as Map)['ar'] ?? '').toString() : '';
    final v = (o['value'] as num?)?.toInt() ?? 0;
    if (v > 0) _value.text = '$v';
    final m = (o['minSubtotal'] as num?)?.toInt() ?? 0;
    if (m > 0) _min.text = '$m';
    final l = (o['usageLimit'] as num?)?.toInt();
    if (l != null) _limit.text = '$l';
    _from = DateTime.tryParse('${o['startsAt'] ?? ''}');
    _to = DateTime.tryParse('${o['endsAt'] ?? ''}');
    _active = o['active'] == true;
  }

  String? _day(DateTime? d) => d == null ? null : '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

  Future<void> _pick(bool from) async {
    final now = DateTime.now();
    final d = await showDatePicker(
      context: context,
      initialDate: (from ? _from : _to) ?? now,
      firstDate: DateTime(now.year - 1),
      lastDate: DateTime(now.year + 3),
    );
    if (d != null) setState(() => from ? _from = d : _to = d);
  }

  Widget _dateBtn(String label, DateTime? v, bool from) => Expanded(
        child: OutlinedButton(
          onPressed: () => _pick(from),
          style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(46)),
          child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            Flexible(child: Text(v == null ? label : '$label: ${_day(v)}', overflow: TextOverflow.ellipsis)),
            if (v != null) ...[
              const SizedBox(width: 6),
              InkWell(onTap: () => setState(() => from ? _from = null : _to = null), child: const Icon(Icons.close, size: 16)),
            ],
          ]),
        ),
      );

  @override
  void dispose() {
    _code.dispose();
    _title.dispose();
    _value.dispose();
    _min.dispose();
    _limit.dispose();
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
    if (_from != null && _to != null && _to!.isBefore(_from!)) return setState(() => _error = 'تاريخ النهاية قبل البداية.');
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final repo = context.read<Repository>();
      final body = {
        'type': _type,
        'code': code,
        'title_ar': title,
        'title_en': title,
        'value': _type == 'free_shipping' ? 0 : value,
        'min_subtotal': int.tryParse(_min.text.trim()) ?? 0,
        'starts_at': _day(_from),
        'ends_at': _day(_to),
        'usage_limit': int.tryParse(_limit.text.trim()),
        'active': _editing ? _active : true,
      };
      if (_editing) {
        await repo.updateOwnerOffer((widget.offer!['id'] as num).toInt(), body);
      } else {
        await repo.createOwnerOffer(body);
      }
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
            Text(_editing ? 'تعديل الكوبون' : 'كوبون جديد', style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w900, color: kNavy)),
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
            const SizedBox(height: 10),
            Row(children: [_dateBtn('يبدأ', _from, true), const SizedBox(width: 8), _dateBtn('ينتهي', _to, false)]),
            const SizedBox(height: 10),
            TextField(controller: _limit, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'أقصى عدد استخدامات (اختياري)')),
            if (_error != null) Padding(padding: const EdgeInsets.only(top: 10), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w600))),
            const SizedBox(height: 16),
            FilledButton(onPressed: _busy ? null : _save, style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)), child: Text(_busy ? 'بيتحفظ…' : (_editing ? 'حفظ التعديلات' : 'حفظ الكوبون'))),
          ],
        ),
      ),
    );
  }
}
