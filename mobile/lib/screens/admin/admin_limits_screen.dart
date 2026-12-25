import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../state/admin_session.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

num _n(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);
String _t(Object? v) => v == null ? '' : v.toString();
Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List<Map<String, dynamic>> _l(Object? v) => v is List ? [for (final e in v) if (e is Map) Map<String, dynamic>.from(e)] : const [];

const _aiKinds = <String, String>{'photo_check': 'فحص الصور', 'moda': 'تويلا', 'stylist': 'تويلا', 'image_gen': 'توليد صور', 'search': 'البحث', 'fit': 'المقاسات'};

/// How many products each shop may add by WhatsApp every month, and how much of the AI's daily allowance is used.
class AdminLimitsScreen extends StatefulWidget {
  const AdminLimitsScreen({super.key});

  @override
  State<AdminLimitsScreen> createState() => _AdminLimitsScreenState();
}

class _AdminLimitsScreenState extends State<AdminLimitsScreen> {
  Map<String, dynamic>? _wa;
  Map<String, dynamic>? _ai;
  Object? _error;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final repo = context.read<AdminRepository>();
    final seesAi = context.read<AdminSession>().can('ai');
    try {
      final wa = _m(await repo.adminCall('GET', '/whatsapp/quota'));
      if (mounted) setState(() { _wa = wa; _error = null; });
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
    if (!seesAi) return;
    try {
      final ai = _m(_m(await repo.adminCall('GET', '/ai-usage'))['gemini']);
      if (mounted) setState(() => _ai = ai);
    } catch (_) {
      // The WhatsApp part still works.
    }
  }

  Future<void> _save(Map<String, dynamic> body) async {
    final repo = context.read<AdminRepository>();
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = true);
    try {
      final wa = _m(await repo.adminCall('PUT', '/whatsapp/quota', body: body));
      if (mounted) setState(() => _wa = wa);
      messenger.showSnackBar(const SnackBar(content: Text('اتحفظ')));
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<int?> _askNumber(String title, int now, {String? help}) async {
    final c = TextEditingController(text: '$now');
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: Text(title),
        content: TextField(controller: c, autofocus: true, keyboardType: TextInputType.number, decoration: InputDecoration(helperText: help, helperMaxLines: 2)),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('رجوع')),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(96, 44)), onPressed: () => Navigator.pop(d, true), child: const Text('احفظ')),
        ],
      ),
    );
    final v = int.tryParse(c.text.trim());
    return ok == true && v != null && v >= 0 ? v : null;
  }

  Future<void> _aiLimit() async {
    final repo = context.read<AdminRepository>();
    final messenger = ScaffoldMessenger.of(context);
    final v = await _askNumber('الحد اليومي للطلبات', _n(_ai?['limit']).toInt(), help: '0 = من غير حد متسجّل. الرقم للمتابعة، والحد الحقيقي عند جوجل.');
    if (v == null) return;
    try {
      final r = _m(await repo.adminCall('PUT', '/ai-usage', body: {'geminiDailyLimit': v}));
      if (mounted) setState(() => _ai = _m(r['gemini']));
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  Widget _card(Widget child) => Container(
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
        child: child,
      );

  Widget _store(Map<String, dynamic> s) {
    final used = _n(s['used']);
    final limit = _n(s['limit']);
    final id = _n(s['id']).toInt();
    final asked = _t(s['requested']).isNotEmpty;
    return _card(Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [
        Expanded(child: Text(_t(s['name']), style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy))),
        if (asked) const Text('طلب زيادة', style: TextStyle(color: kOrangeInk, fontWeight: FontWeight.w800, fontSize: 12)),
        Switch(value: s['enabled'] == true, onChanged: _busy ? null : (v) => _save({'store_id': id, 'store_enabled': v})),
      ]),
      ClipRRect(
        borderRadius: BorderRadius.circular(8),
        child: LinearProgressIndicator(minHeight: 7, value: limit > 0 ? (used / limit).clamp(0, 1).toDouble() : 0, backgroundColor: kSurface, color: used >= limit ? kSale : kOk),
      ),
      Row(children: [
        Expanded(child: Text('${used.toInt()} من ${limit.toInt()} الشهر ده${s['custom'] == true ? ' · حد خاص' : ''}', style: const TextStyle(color: kMuted, fontSize: 12.5))),
        if (s['custom'] == true) TextButton(onPressed: _busy ? null : () => _save({'store_id': id, 'limit': null}), child: const Text('رجّعه للعام')),
        TextButton(
          onPressed: _busy
              ? null
              : () async {
                  final v = await _askNumber('حد ${_t(s['name'])} في الشهر', limit.toInt());
                  if (v != null) await _save({'store_id': id, 'limit': v});
                },
          child: const Text('غيّر الحد'),
        ),
      ]),
    ]));
  }

  Widget _aiCard(Map<String, dynamic> a) {
    final today = _m(a['today']);
    final kinds = _m(today['kinds']);
    final limit = _n(a['limit']);
    final total = _n(today['total']);
    final stopped = a['stopped'] == true;
    return _card(Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [
        Icon(stopped ? Icons.error_outline : Icons.check_circle_outline, color: stopped ? kSale : kOk, size: 20),
        const SizedBox(width: 8),
        Expanded(child: Text(a['configured'] != true ? 'مش متفعّل على السيرفر' : (stopped ? 'وقف: الحد اليومي خلص' : 'شغّال'), style: TextStyle(fontWeight: FontWeight.w800, color: stopped ? kSale : kNavy))),
        TextButton(onPressed: _aiLimit, child: const Text('الحد اليومي')),
      ]),
      Text('النهاردة ${total.toInt()} طلب${limit > 0 ? ' من ${limit.toInt()}' : ''} · نجح ${_n(today['ok']).toInt()} · اترفض للحد ${_n(today['limited']).toInt()} · فشل ${_n(today['failed']).toInt()}', style: const TextStyle(color: kMuted, fontSize: 12.5, height: 1.6)),
      if (limit > 0)
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 6),
          child: ClipRRect(borderRadius: BorderRadius.circular(8), child: LinearProgressIndicator(minHeight: 7, value: (total / limit).clamp(0, 1).toDouble(), backgroundColor: kSurface, color: total >= limit ? kSale : kOk)),
        ),
      if (kinds.isNotEmpty) Text(kinds.entries.map((e) => '${_aiKinds[e.key] ?? e.key}: ${_n(e.value).toInt()}').join(' · '), style: const TextStyle(fontSize: 12.5)),
      if (stopped && _t(a['resetsAt']).isNotEmpty) Text('بيرجع يشتغل ${formatDateTime(_t(a['resetsAt']))}', style: const TextStyle(color: kSale, fontSize: 12.5, fontWeight: FontWeight.w700)),
    ]));
  }

  @override
  Widget build(BuildContext context) {
    final wa = _wa;
    final ai = _ai;
    final stores = _l(wa?['stores'])..sort((a, b) => (_t(b['requested']).isNotEmpty ? 1 : 0) - (_t(a['requested']).isNotEmpty ? 1 : 0));
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'الحدود والاستهلاك'),
      body: RefreshIndicator(
        onRefresh: _load,
        child: wa == null
            ? scrollableState(context, _error == null ? const LoadingView() : ErrorView(message: errorText(_error), onRetry: _load))
            : ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.fromLTRB(14, 12, 14, 40),
                children: [
                  if (ai != null) ...[const DashHeading('استهلاك الذكاء الاصطناعي'), _aiCard(ai)],
                  const DashHeading('إضافة المنتجات بالواتساب'),
                  _card(Column(children: [
                    Row(children: [
                      const Expanded(child: Text('الخدمة شغّالة لكل المحلات', style: TextStyle(fontWeight: FontWeight.w700, color: kNavy))),
                      Switch(value: wa['enabled'] == true, onChanged: _busy ? null : (v) => _save({'enabled': v})),
                    ]),
                    Row(children: [
                      Expanded(child: Text('الحد العام: ${_n(wa['default']).toInt()} منتج في الشهر لكل محل', style: const TextStyle(color: kMuted, fontSize: 13))),
                      TextButton(
                        onPressed: _busy
                            ? null
                            : () async {
                                final v = await _askNumber('الحد العام في الشهر', _n(wa['default']).toInt());
                                if (v != null) await _save({'default': v});
                              },
                        child: const Text('غيّره'),
                      ),
                    ]),
                  ])),
                  if (stores.isEmpty) const Padding(padding: EdgeInsets.all(16), child: Text('لسه مفيش محل ضاف منتجات بالواتساب.', textAlign: TextAlign.center, style: TextStyle(color: kMuted))),
                  for (final s in stores) _store(s),
                ],
              ),
      ),
    );
  }
}
