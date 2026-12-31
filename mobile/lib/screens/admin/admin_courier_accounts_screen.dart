import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

num _n(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);
String _t(Object? v) => v == null ? '' : v.toString();
Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List<Map<String, dynamic>> _l(Object? v) => v is List ? [for (final e in v) if (e is Map) Map<String, dynamic>.from(e)] : const [];

/// What each courier collected, what he already handed over and what is still with him. Records or undoes a handover.
class AdminCourierAccountsScreen extends StatefulWidget {
  const AdminCourierAccountsScreen({super.key});

  @override
  State<AdminCourierAccountsScreen> createState() => _AdminCourierAccountsScreenState();
}

class _AdminCourierAccountsScreenState extends State<AdminCourierAccountsScreen> {
  late Future<Map<String, dynamic>> _future = _load();

  Future<Map<String, dynamic>> _load() async => _m(await context.read<AdminRepository>().adminCall('GET', '/couriers', query: {'days': '14'}));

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

  Future<void> _do(Future<void> Function() job, String done) async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      await job();
      messenger.showSnackBar(SnackBar(content: Text(done)));
      if (mounted) await _refresh();
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  Future<void> _receive(Map<String, dynamic> c) async {
    final repo = context.read<AdminRepository>();
    final due = _n(c['outstanding']);
    final amount = TextEditingController(text: due > 0 ? '${due.round()}' : '');
    final note = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: Text('استلمت من ${_t(c['name'])}'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(controller: amount, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'المبلغ بالجنيه')),
          const SizedBox(height: 10),
          TextField(controller: note, maxLength: 120, decoration: const InputDecoration(labelText: 'ملاحظة (اختياري)', counterText: '')),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('رجوع')),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(96, 44)), onPressed: () => Navigator.pop(d, true), child: const Text('سجّل')),
        ],
      ),
    );
    final value = int.tryParse(amount.text.trim()) ?? 0;
    final text = note.text.trim();
    if (ok != true || !mounted) return;
    if (value < 1) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('اكتب مبلغ صحيح.')));
      return;
    }
    await _do(() => repo.adminCall('POST', '/couriers/${_n(c['id']).toInt()}/settlements', body: {'amount': value, if (text.isNotEmpty) 'note': text}), 'اتسجّل الاستلام');
  }

  Future<void> _undo(Map<String, dynamic> s) async {
    final repo = context.read<AdminRepository>();
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('تمسح التسجيل ده؟'),
        content: Text('${formatEgp(_n(s['amount']))} بتاريخ ${_t(s['day'])} هترجع تتحسب على المندوب.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('رجوع')),
          FilledButton(style: FilledButton.styleFrom(backgroundColor: kSale, minimumSize: const Size(96, 44)), onPressed: () => Navigator.pop(d, true), child: const Text('امسح')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    await _do(() => repo.adminCall('DELETE', '/couriers/settlements/${_n(s['id']).toInt()}'), 'اتمسح');
  }

  Widget _num(String label, num v, {Color color = kNavy}) => Expanded(
        child: Column(children: [
          FittedBox(fit: BoxFit.scaleDown, child: Text(formatEgp(v), style: TextStyle(fontWeight: FontWeight.w900, color: color, fontSize: 15))),
          Text(label, style: const TextStyle(color: kMuted, fontSize: 11.5)),
        ]),
      );

  Widget _courier(Map<String, dynamic> c) {
    final daily = _l(c['daily']);
    final settles = _l(c['settlements']);
    final due = _n(c['outstanding']);
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
      child: Material(
        color: Colors.transparent,
        child: Column(children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 12, 14, 8),
            child: Column(children: [
              Row(children: [
                Expanded(child: Text(_t(c['name']), style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 15))),
                if (c['active'] != true) const Text('متوقف', style: TextStyle(color: kMuted, fontSize: 12)),
                Text(' ${_n(c['runsTotal']).toInt()} مشوار', style: const TextStyle(color: kMuted, fontSize: 12)),
              ]),
              const SizedBox(height: 10),
              Row(children: [
                _num('المطلوب منه', _n(c['earnedTotal'])),
                _num('سلّمه', _n(c['settledTotal']), color: kOk),
                _num('لسه معاه', due, color: due > 0 ? kSale : kNavy),
              ]),
              const SizedBox(height: 10),
              SizedBox(
                width: double.infinity,
                child: FilledButton.icon(
                  style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(44)),
                  onPressed: () => _receive(c),
                  icon: const Icon(Icons.payments_outlined, size: 18),
                  label: const Text('استلمت منه فلوس'),
                ),
              ),
            ]),
          ),
          if (daily.isNotEmpty || settles.isNotEmpty)
            ExpansionTile(
              shape: const Border(),
              title: const Text('التفاصيل', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
              childrenPadding: const EdgeInsets.fromLTRB(14, 0, 14, 12),
              expandedCrossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (daily.isNotEmpty) const Text('آخر 14 يوم', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 13)),
                for (final d in daily)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 5),
                    child: Row(children: [
                      Expanded(
                        child: Text(
                          '${_t(d['day'])} · ${_n(d['orders']).toInt()} طلب${_n(d['wageMissing']) > 0 ? ' · ${_n(d['wageMissing']).toInt()} من غير أجرة' : ''}',
                          style: const TextStyle(fontSize: 12.5, color: kMuted),
                        ),
                      ),
                      Text(formatEgp(_n(d['net'])), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5)),
                    ]),
                  ),
                if (settles.isNotEmpty) const Padding(padding: EdgeInsets.only(top: 8), child: Text('اللي اتسجّل إنه سلّمه', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 13))),
                for (final s in settles)
                  Row(children: [
                    Expanded(child: Text([_t(s['day']), _t(s['note'])].where((e) => e.isNotEmpty).join(' · '), style: const TextStyle(fontSize: 12.5, color: kMuted))),
                    Text(formatEgp(_n(s['amount'])), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5, color: kOk)),
                    IconButton(tooltip: 'امسح التسجيل', visualDensity: VisualDensity.compact, onPressed: () => _undo(s), icon: const Icon(Icons.undo_rounded, size: 18, color: kSale)),
                  ]),
              ],
            ),
        ]),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'حساب المناديب', subtitle: 'حصّلوا كام وسلّموا كام'),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: FutureBuilder<Map<String, dynamic>>(
          future: _future,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done) return scrollableState(context, const LoadingView());
            if (snap.hasError) return scrollableState(context, ErrorView(message: errorText(snap.error), onRetry: _refresh));
            final d = snap.requireData;
            final list = _l(d['couriers'])..sort((a, b) => _n(b['outstanding']).compareTo(_n(a['outstanding'])));
            final free = _m(d['unassigned']);
            return ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(14, 14, 14, 40),
              children: [
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(color: const Color(0xFFFFF0E4), borderRadius: BorderRadius.circular(18)),
                  child: Row(children: [
                    const Expanded(child: Text('إجمالي اللي لسه مع المناديب', style: TextStyle(fontWeight: FontWeight.w700, color: kNavy))),
                    Text(formatEgp(_n(d['totalOutstanding'])), style: const TextStyle(fontWeight: FontWeight.w900, color: kOrangeInk, fontSize: 19)),
                  ]),
                ),
                if (_n(free['runs']) > 0)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Text('${_n(free['runs']).toInt()} مشوار اتسلّم من غير مندوب متسجّل (${formatEgp(_n(free['handover']))}). عيّن المندوب من «التوصيل والمناديب».', style: const TextStyle(color: kSale, fontSize: 12.5, height: 1.5)),
                  ),
                const SizedBox(height: 12),
                if (list.isEmpty) const Padding(padding: EdgeInsets.all(32), child: EmptyView(message: 'لسه مفيش مناديب.')),
                for (final c in list) _courier(c),
              ],
            );
          },
        ),
      ),
    );
  }
}
