import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../models/admin_extra.dart';
import '../../widgets/app_chrome.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/pick.dart';

/// Platform coupons funded by Twist: see usage and switch them on or off. Tap + to make a new one.
class AdminCouponsScreen extends StatefulWidget {
  const AdminCouponsScreen({super.key});

  @override
  State<AdminCouponsScreen> createState() => _AdminCouponsScreenState();
}

class _AdminCouponsScreenState extends State<AdminCouponsScreen> with PickMany {
  String _term = '';
  late Future<List<AdminCoupon>> _future = context.read<AdminRepository>().coupons();

  Future<void> _refresh() async {
    final next = context.read<AdminRepository>().coupons();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  Future<void> _toggle(AdminCoupon c, bool on) async {
    try {
      await context.read<AdminRepository>().setCouponActive(c, on);
      await _refresh();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  Future<void> _create() async {
    final made = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => const _NewCouponSheet(),
    );
    if (made == true) await _refresh();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: navyAppBar(title: 'كوبونات تويست'),
      floatingActionButton: picking ? null : FloatingActionButton.extended(
        backgroundColor: kOrange,
        foregroundColor: Colors.white,
        onPressed: _create,
        icon: const Icon(Icons.add),
        label: const Text('كوبون جديد'),
      ),
      body: FutureBuilder<List<AdminCoupon>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
          final all = snap.requireData;
          final items = _term.isEmpty ? all : all.where((c) => '${c.code} ${c.title}'.toLowerCase().contains(_term)).toList();
          if (all.isEmpty) {
            return const EmptyState(icon: Icons.local_offer_outlined, title: 'مفيش كوبونات', body: 'اضغط «كوبون جديد» وابدأ.');
          }
          final repo = context.read<AdminRepository>();
          return withPickBar<AdminCoupon>(
            items: items,
            idOf: (c) => c.id,
            onDone: _refresh,
            actions: [
              PickAction(label: 'تفعيل', icon: Icons.play_arrow_outlined, only: (c) => !c.active, run: (c, _) => repo.setCouponActive(c, true), done: 'اتفعّلوا'),
              PickAction(label: 'إيقاف', icon: Icons.pause_outlined, only: (c) => c.active, run: (c, _) => repo.setCouponActive(c, false), done: 'اتوقفوا'),
              PickAction(label: 'حذف', icon: Icons.delete_outline, danger: true, confirm: (_) => 'اللي اتستخدم قبل كده هيتوقف ويفضل في السجل، والباقي هيتحذف نهائي.', run: (c, _) async => repo.adminCall('DELETE', '/coupons/${c.id}'), done: 'اتحذفوا'),
            ],
            child: RefreshIndicator(
            onRefresh: _refresh,
            child: ListView.separated(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.all(12),
              itemCount: items.length + 1,
              separatorBuilder: (_, __) => const SizedBox(height: 10),
              itemBuilder: (context, i) {
                if (i == 0) {
                  return TextField(
                    decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'دوّر بالكود أو الاسم', isDense: true),
                    onChanged: (v) => setState(() => _term = v.trim().toLowerCase()),
                  );
                }
                i -= 1;
                final c = items[i];
                return Container(
                  padding: const EdgeInsetsDirectional.fromSTEB(6, 14, 14, 14),
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: picked.contains(c.id) ? kOrange : kLine)),
                  child: Row(
                    children: [
                      pickBox(c.id),
                      const SizedBox(width: 4),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(c.code, textDirection: TextDirection.ltr, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kNavy, letterSpacing: 1)),
                            Text('${c.title} · ${c.label}', style: const TextStyle(color: kMuted, fontSize: 12.5)),
                            const SizedBox(height: 4),
                            Text('اتستخدم ${c.uses} مرة · خصم ${formatEgp(c.discountTotal)}', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600)),
                          ],
                        ),
                      ),
                      Switch(value: c.active, onChanged: (v) => _toggle(c, v)),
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

class _NewCouponSheet extends StatefulWidget {
  const _NewCouponSheet();

  @override
  State<_NewCouponSheet> createState() => _NewCouponSheetState();
}

class _NewCouponSheetState extends State<_NewCouponSheet> {
  final _code = TextEditingController();
  final _title = TextEditingController();
  final _value = TextEditingController();
  final _max = TextEditingController();
  final _min = TextEditingController();
  final _limit = TextEditingController();
  String _type = 'percentage';
  bool _first = false;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    for (final c in [_code, _title, _value, _max, _min, _limit]) {
      c.dispose();
    }
    super.dispose();
  }

  int? _int(TextEditingController c) => int.tryParse(c.text.trim());

  Future<void> _save() async {
    final code = _code.text.trim().toUpperCase();
    final title = _title.text.trim();
    if (!RegExp(r'^[A-Z0-9_-]{3,20}$').hasMatch(code)) {
      setState(() => _error = 'الكود حروف إنجليزي وأرقام من 3 لـ 20');
      return;
    }
    if (title.length < 2) {
      setState(() => _error = 'اكتب اسم للكوبون');
      return;
    }
    final value = _int(_value) ?? 0;
    if (_type == 'percentage' && (value < 1 || value > 100)) {
      setState(() => _error = 'النسبة من 1 لـ 100');
      return;
    }
    if (_type == 'fixed' && value < 1) {
      setState(() => _error = 'اكتب قيمة الخصم');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await context.read<AdminRepository>().createCoupon({
        'code': code,
        'type': _type,
        'value': _type == 'free_shipping' ? 0 : value,
        'max_discount': _type == 'percentage' ? _int(_max) : null,
        'min_subtotal': _int(_min) ?? 0,
        'first_order_only': _first,
        'per_phone_limit': 1,
        'title_ar': title,
        'title_en': title,
        'usage_limit': _int(_limit),
        'promoted': false,
        'active': true,
      });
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

  Widget _field(TextEditingController c, String label, {bool number = false, bool ltr = false}) => Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: TextField(
          controller: c,
          keyboardType: number ? TextInputType.number : TextInputType.text,
          textDirection: ltr ? TextDirection.ltr : null,
          decoration: InputDecoration(labelText: label),
        ),
      );

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text('كوبون جديد', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: kNavy)),
            const SizedBox(height: 12),
            SegmentedButton<String>(
              segments: const [
                ButtonSegment(value: 'percentage', label: Text('نسبة %')),
                ButtonSegment(value: 'fixed', label: Text('مبلغ')),
                ButtonSegment(value: 'free_shipping', label: Text('شحن مجاني')),
              ],
              selected: {_type},
              onSelectionChanged: (v) => setState(() => _type = v.first),
            ),
            const SizedBox(height: 12),
            _field(_code, 'الكود (مثال: TWIST10)', ltr: true),
            _field(_title, 'اسم الكوبون'),
            if (_type != 'free_shipping') _field(_value, _type == 'percentage' ? 'نسبة الخصم %' : 'قيمة الخصم ج.م', number: true),
            if (_type == 'percentage') _field(_max, 'أقصى خصم ج.م (اختياري)', number: true),
            _field(_min, 'أقل قيمة للطلب ج.م (اختياري)', number: true),
            _field(_limit, 'أقصى عدد استخدامات (اختياري)', number: true),
            SwitchListTile(contentPadding: EdgeInsets.zero, value: _first, onChanged: (v) => setState(() => _first = v), title: const Text('لأول طلب بس')),
            if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(_error!, style: const TextStyle(color: kSale))),
            FilledButton(onPressed: _busy ? null : _save, child: Text(_busy ? 'بيتحفظ...' : 'حفظ الكوبون')),
          ],
        ),
      ),
    );
  }
}
