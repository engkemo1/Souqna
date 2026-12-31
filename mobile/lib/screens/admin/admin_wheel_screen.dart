import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import 'admin_wheel_log.dart';

/// Wheel of fortune control: switch it on, require sign-in, see the odds and what it has cost, toggle or delete prizes.
class AdminWheelScreen extends StatefulWidget {
  const AdminWheelScreen({super.key});

  @override
  State<AdminWheelScreen> createState() => _AdminWheelScreenState();
}

class _AdminWheelScreenState extends State<AdminWheelScreen> {
  late Future<Map<String, dynamic>> _future = context.read<AdminRepository>().wheel();

  Future<void> _refresh() async {
    final next = context.read<AdminRepository>().wheel();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  Future<void> _do(Future<void> Function() action) async {
    try {
      await action();
      await _refresh();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  num _n(Object? v) => v is num ? v : 0;

  /// A new prize, or changes to [p].
  Future<void> _addPrize([Map? p]) async {
    String type = '${p?['type'] ?? 'percentage'}';
    final value = TextEditingController(text: '${p == null ? 10 : _n(p['value'])}');
    final min = TextEditingController(text: '${p == null ? 0 : _n(p['min_subtotal'])}');
    final weight = TextEditingController(text: '${p == null ? 10 : _n(p['weight'])}');
    final daily = TextEditingController(text: '${p == null || p['daily'] == null ? 10 : _n(p['daily'])}');
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (sheet) => StatefulBuilder(
        builder: (sheet, setS) => Padding(
          padding: EdgeInsets.fromLTRB(20, 4, 20, MediaQuery.of(sheet).viewInsets.bottom + 20),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text(p == null ? 'جايزة جديدة' : 'تعديل الجايزة', style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w900, color: kNavy)),
            const SizedBox(height: 12),
            SegmentedButton<String>(
              segments: const [ButtonSegment(value: 'percentage', label: Text('نسبة ٪')), ButtonSegment(value: 'fixed', label: Text('مبلغ')), ButtonSegment(value: 'free_shipping', label: Text('شحن مجاني'))],
              selected: {type},
              onSelectionChanged: (s) => setS(() => type = s.first),
            ),
            if (type != 'free_shipping') ...[
              const SizedBox(height: 10),
              TextField(controller: value, keyboardType: TextInputType.number, decoration: InputDecoration(labelText: type == 'percentage' ? 'نسبة الخصم' : 'قيمة الخصم بالجنيه')),
            ],
            const SizedBox(height: 10),
            TextField(controller: min, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'أقل قيمة للطلب (اختياري)')),
            const SizedBox(height: 10),
            TextField(controller: weight, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'فرصة الظهور (رقم أكبر = أكتر)')),
            const SizedBox(height: 10),
            TextField(controller: daily, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'أقصى عدد في اليوم (بيحدد التكلفة)')),
            const SizedBox(height: 14),
            FilledButton(style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)), onPressed: () => Navigator.pop(sheet, true), child: Text(p == null ? 'إضافة الجايزة' : 'احفظ')),
          ]),
        ),
      ),
    );
    if (ok != true || !mounted) return;
    final body = {
      if (p != null) 'max_discount': p['max_discount'],
      if (p != null) 'days': p['days'],
      if (p != null) 'active': p['active'] == true,
      'type': type,
      'value': type == 'free_shipping' ? 0 : (int.tryParse(value.text.trim()) ?? 0),
      'min_subtotal': int.tryParse(min.text.trim()) ?? 0,
      'weight': int.tryParse(weight.text.trim()) ?? 10,
      'daily': int.tryParse(daily.text.trim()) ?? 0,
    };
    _do(() => context.read<AdminRepository>().adminCall(p == null ? 'POST' : 'PUT', p == null ? '/wheel/prizes' : '/wheel/prizes/${_n(p['id']).toInt()}', body: body));
  }

  @override
  Widget build(BuildContext context) {
    final repo = context.read<AdminRepository>();
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'عجلة الحظ'),
      floatingActionButton: FloatingActionButton.extended(
        backgroundColor: kOrange,
        foregroundColor: Colors.white,
        onPressed: _addPrize,
        icon: const Icon(Icons.add),
        label: const Text('جايزة'),
      ),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
          final d = snap.requireData;
          final stats = (d['stats'] as Map?) ?? const {};
          final prizes = (d['prizes'] is List ? d['prizes'] as List : const []).whereType<Map>().toList();
          return RefreshIndicator(
            onRefresh: _refresh,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(14, 14, 14, 100),
              children: [
                Container(
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
                  child: Column(children: [
                    SwitchListTile(
                      value: d['enabled'] == true,
                      activeThumbColor: kOrange,
                      title: const Text('العجلة شغّالة', style: TextStyle(fontWeight: FontWeight.w800)),
                      subtitle: Text(d['envOn'] == true ? 'ظاهرة للعملاء لما تكون شغّالة' : 'لازم تتفعّل من إعدادات السيرفر (WHEEL=1) عشان تظهر'),
                      onChanged: (v) => _do(() => repo.setWheelEnabled(v)),
                    ),
                    const Divider(height: 1),
                    SwitchListTile(
                      value: d['requireLogin'] == true,
                      activeThumbColor: kOrange,
                      title: const Text('تسجيل الدخول مطلوب', style: TextStyle(fontWeight: FontWeight.w800)),
                      subtitle: const Text('لفّة واحدة لكل حساب'),
                      onChanged: (v) => _do(() => repo.setWheelLoginRequired(v)),
                    ),
                  ]),
                ),
                const SizedBox(height: 12),
                Row(children: [
                  for (final e in [('لفّات', _n(stats['total'])), ('النهاردة', _n(stats['today'])), ('كوبونات', _n(stats['coupons'])), ('اتستخدمت', _n(stats['used']))])
                    Expanded(
                      child: Container(
                        margin: const EdgeInsetsDirectional.only(end: 8),
                        padding: const EdgeInsets.symmetric(vertical: 12),
                        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
                        child: Column(children: [
                          Text('${e.$2.toInt()}', style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w900, color: kNavy)),
                          Text(e.$1, style: const TextStyle(color: kMuted, fontSize: 11.5)),
                        ]),
                      ),
                    ),
                ]),
                const SizedBox(height: 8),
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(color: const Color(0xFFFFF4EC), borderRadius: BorderRadius.circular(14)),
                  child: Text('تكلفة الخصومات المستخدمة: ${formatEgp(_n(stats['cost']))}', style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
                ),
                const SizedBox(height: 16),
                const Text('الجوايز', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kNavy)),
                const SizedBox(height: 8),
                for (final p in prizes)
                  Container(
                    margin: const EdgeInsets.only(bottom: 8),
                    padding: const EdgeInsets.fromLTRB(14, 8, 6, 8),
                    decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
                    child: Row(children: [
                      Expanded(
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text('${p['label'] ?? ''}', style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                          Text('احتمال ${_n(p['chance'])}٪ · اتسحبت ${_n((p['stats'] as Map?)?['total']).toInt()} مرة', style: const TextStyle(color: kMuted, fontSize: 12)),
                        ]),
                      ),
                      if (p['type'] != 'none') IconButton(tooltip: 'تعديل', icon: const Icon(LucideIcons.pencil, size: 18, color: kNavy), onPressed: () => _addPrize(p)),
                      Switch(value: p['active'] == true, activeThumbColor: kOrange, onChanged: (v) => _do(() => repo.setPrizeActive((p['id'] as num).toInt(), v))),
                      if (p['type'] != 'none') IconButton(icon: const Icon(LucideIcons.trash2, size: 18, color: kSale), onPressed: () => _do(() => repo.deletePrize((p['id'] as num).toInt()))),
                    ]),
                  ),
                AdminWheelLog(blocked: [for (final b in (d['blocked'] is List ? d['blocked'] as List : const [])) if (b is Map) Map<String, dynamic>.from(b)], onChanged: _refresh),
              ],
            ),
          );
        },
      ),
    );
  }
}
