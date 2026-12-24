import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

num _n(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);
Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List<Map<String, dynamic>> _l(Object? v) => (v is List ? v : const []).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();

const _stateAr = {'off': 'غير مفعّل', 'pending': 'قيد التجهيز', 'paused': 'موقوف', 'active': 'ساري', 'grace': 'فترة سماح', 'expired': 'منتهي', 'none': 'مفيش ربط'};
const _statusAr = {'none': 'مفيش', 'pending': 'قيد التجهيز', 'active': 'مفعّل', 'paused': 'موقوف'};

Color _stateColor(String s) => switch (s) {
      'active' => kOk,
      'grace' => const Color(0xFFB7791F),
      'expired' || 'paused' => kSale,
      _ => kMuted,
    };

/// Cashier link per shop: choose the system, API key, subscription of the link, sync log.
class AdminCashierScreen extends StatefulWidget {
  const AdminCashierScreen({super.key});

  @override
  State<AdminCashierScreen> createState() => _AdminCashierScreenState();
}

class _AdminCashierScreenState extends State<AdminCashierScreen> {
  Map<String, dynamic>? _d;
  Object? _error;
  String _q = '';

  AdminRepository get _repo => context.read<AdminRepository>();

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final d = await _repo.cashierOverview();
      if (mounted) {
        setState(() {
          _d = d;
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final d = _d;
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'ربط الكاشير', subtitle: 'مفتاح الربط والاشتراك والسجل لكل محل'),
      body: d == null
          ? (_error != null ? ErrorView(message: errorText(_error), onRetry: _load) : const LoadingView())
          : RefreshIndicator(onRefresh: _load, child: _body(d)),
    );
  }

  Widget _body(Map<String, dynamic> d) {
    final links = _l(d['links']);
    final shown = links.where((l) => _q.isEmpty || '${l['storeName']} ${l['slug']}'.toLowerCase().contains(_q.toLowerCase())).toList();
    final systems = {for (final s in _l(d['systems'])) '${s['id']}': '${s['name']}'};
    final enabled = d['enabled'] == true;
    final linked = links.where((l) => l['cashierId'] != null).length;
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(14, 12, 14, 40),
      children: [
        Container(
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: enabled ? kOk : kLine)),
          child: SwitchListTile(
            value: enabled,
            activeThumbColor: kOk,
            contentPadding: const EdgeInsets.fromLTRB(16, 6, 10, 6),
            title: const Text('تشغيل ربط الكاشير على المنصة', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
            subtitle: Text('$linked محل مربوط من ${links.length}. لو مقفول، الربط مبيشتغلش لأي محل حتى لو متظبط.', style: const TextStyle(height: 1.5, fontSize: 12.5)),
            onChanged: (v) async {
              try {
                final r = await _repo.setCashierRollout(v);
                if (mounted) setState(() => _d = r);
              } catch (e) {
                if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
              }
            },
          ),
        ),
        const SizedBox(height: 12),
        TextField(onChanged: (v) => setState(() => _q = v.trim()), decoration: InputDecoration(isDense: true, hintText: 'دوّر على محل', prefixIcon: const Icon(Icons.search_rounded), filled: true, fillColor: Colors.white, border: OutlineInputBorder(borderRadius: BorderRadius.circular(14)))),
        const SizedBox(height: 10),
        for (final l in shown)
          Container(
            margin: const EdgeInsets.only(bottom: 8),
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
            child: ListTile(
              title: Text('${l['storeName']}', style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
              subtitle: Text(l['cashierId'] == null ? 'مفيش نظام كاشير' : '${systems['${l['cashierId']}'] ?? l['cashierId']}', style: const TextStyle(fontSize: 12.5)),
              trailing: Container(
                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                decoration: BoxDecoration(color: _stateColor('${l['state']}').withValues(alpha: .12), borderRadius: BorderRadius.circular(20)),
                child: Text(_stateAr['${l['state']}'] ?? '${l['state']}', style: TextStyle(color: _stateColor('${l['state']}'), fontSize: 11.5, fontWeight: FontWeight.w700)),
              ),
              onTap: () async {
                await Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => _StoreCashierScreen(link: l, systems: _l(d['systems']))));
                _load();
              },
            ),
          ),
      ],
    );
  }
}

class _StoreCashierScreen extends StatefulWidget {
  const _StoreCashierScreen({required this.link, required this.systems});

  final Map<String, dynamic> link;
  final List<Map<String, dynamic>> systems;

  @override
  State<_StoreCashierScreen> createState() => _StoreCashierScreenState();
}

class _StoreCashierScreenState extends State<_StoreCashierScreen> {
  late Map<String, dynamic> _link = widget.link;
  Map<String, dynamic>? _tools;
  Object? _error;
  bool _busy = false;
  String? _fresh;
  late String? _cashierId = _link['cashierId'] == null ? null : '${_link['cashierId']}';
  late String _status = '${_link['status'] ?? 'pending'}' == 'none' ? 'pending' : '${_link['status']}';
  late final _note = TextEditingController(text: '${_link['note'] ?? ''}');
  late final _ends = TextEditingController(text: '${_link['endsAt'] ?? ''}');
  late final _grace = TextEditingController(text: '${_link['graceDays'] ?? 7}');
  final _amount = TextEditingController();
  final _payNote = TextEditingController();
  int _months = 1;
  String? _openLog;
  Map<String, dynamic>? _logDetails;

  String get _slug => '${_link['slug']}';
  AdminRepository get _repo => context.read<AdminRepository>();

  @override
  void initState() {
    super.initState();
    _loadTools();
  }

  @override
  void dispose() {
    for (final c in [_note, _ends, _grace, _amount, _payNote]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _loadTools() async {
    try {
      final t = await _repo.cashierTools(_slug);
      if (mounted) setState(() => _tools = t);
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  void _toast(String m) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(m)));

  Future<void> _do(Future<void> Function() f, String ok) async {
    setState(() => _busy = true);
    try {
      await f();
      _toast(ok);
      await _loadTools();
    } catch (e) {
      _toast(errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _saveLink({bool dates = false}) => _do(() async {
        final r = await _repo.saveCashierLink(_slug, {
          'cashierId': _cashierId,
          'status': _status,
          'note': _note.text.trim(),
          if (dates) 'endsAt': _ends.text.trim().isEmpty ? null : _ends.text.trim(),
          if (dates) 'graceDays': int.tryParse(_grace.text.trim()) ?? 0,
        });
        final fresh = _l(r['links']).where((l) => l['slug'] == _slug);
        if (fresh.isNotEmpty && mounted) setState(() => _link = fresh.first);
      }, 'اتحفظ');

  Future<bool> _confirm(String t, String b) async =>
      await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(title: Text(t), content: Text(b), actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('لأ')), FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('أكّد'))]),
      ) ??
      false;

  Widget _card(String title, List<Widget> children) => Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(title, style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy)), const SizedBox(height: 10), ...children]),
      );

  @override
  Widget build(BuildContext context) {
    final t = _tools;
    final key = t?['key'] is Map ? _m(t!['key']) : null;
    final log = _l(t?['log']);
    final subs = _l(t?['subscription']);
    final hasSystem = _link['cashierId'] != null;
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: '${_link['storeName']}', subtitle: 'ربط الكاشير'),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(14, 12, 14, 40),
        children: [
          _card('نظام الكاشير', [
            DropdownButtonFormField<String?>(
              initialValue: _cashierId,
              isExpanded: true,
              decoration: const InputDecoration(labelText: 'النظام'),
              items: [const DropdownMenuItem(value: null, child: Text('مفيش (فكّ الربط)')), for (final s in widget.systems) DropdownMenuItem(value: '${s['id']}', child: Text('${s['name']}${s['connector'] == 'planned' ? ' (لسه مش جاهز)' : ''}', overflow: TextOverflow.ellipsis))],
              onChanged: (v) => setState(() => _cashierId = v),
            ),
            const SizedBox(height: 10),
            Wrap(spacing: 8, children: [for (final s in const ['pending', 'active', 'paused']) ChoiceChip(label: Text(_statusAr[s]!), selected: _status == s, onSelected: (_) => setState(() => _status = s))]),
            const SizedBox(height: 10),
            TextField(controller: _note, maxLength: 300, decoration: const InputDecoration(labelText: 'ملاحظة')),
            FilledButton(style: FilledButton.styleFrom(backgroundColor: kOrange, minimumSize: const Size.fromHeight(48)), onPressed: _busy ? null : () => _saveLink(), child: const Text('حفظ')),
          ]),
          if (hasSystem)
            _card('اشتراك الكاشير (${_stateAr['${_link['state']}'] ?? _link['state']})', [
              const Text('مستقل عن اشتراك Twist. لما يخلص + أيام السماح بيقف الربط بس والبيانات بتفضل. من غير تاريخ نهاية: مفيش انتهاء تلقائي.', style: TextStyle(color: kMuted, fontSize: 12, height: 1.6)),
              const SizedBox(height: 10),
              Row(children: [
                Expanded(
                  child: TextField(
                    controller: _ends,
                    readOnly: true,
                    decoration: InputDecoration(labelText: 'ينتهي في', suffixIcon: IconButton(icon: const Icon(Icons.clear, size: 18), onPressed: () => setState(_ends.clear))),
                    onTap: () async {
                      final now = DateTime.now();
                      final p = await showDatePicker(context: context, initialDate: DateTime.tryParse(_ends.text) ?? now, firstDate: DateTime(now.year - 1), lastDate: DateTime(now.year + 5));
                      if (p != null) setState(() => _ends.text = '${p.year}-${p.month.toString().padLeft(2, '0')}-${p.day.toString().padLeft(2, '0')}');
                    },
                  ),
                ),
                const SizedBox(width: 10),
                SizedBox(width: 100, child: TextField(controller: _grace, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'أيام السماح'))),
              ]),
              const SizedBox(height: 8),
              OutlinedButton(onPressed: _busy ? null : () => _saveLink(dates: true), child: const Text('حفظ التواريخ')),
              const Divider(height: 24),
              Row(children: [
                Expanded(
                  child: DropdownButtonFormField<int>(
                    initialValue: _months,
                    decoration: const InputDecoration(labelText: 'مدة الدفعة'),
                    items: [for (final m in const [1, 2, 3, 6, 12]) DropdownMenuItem(value: m, child: Text('$m شهر'))],
                    onChanged: (v) => setState(() => _months = v ?? 1),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(child: TextField(controller: _amount, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'المبلغ', suffixText: 'ج.م'))),
              ]),
              TextField(controller: _payNote, maxLength: 200, decoration: const InputDecoration(labelText: 'ملاحظة')),
              FilledButton(
                onPressed: _busy
                    ? null
                    : () => _do(() async {
                          await _repo.extendCashier(_slug, months: _months, amount: int.tryParse(_amount.text.trim()) ?? 0, note: _payNote.text.trim());
                          final r = await _repo.cashierOverview();
                          final fresh = _l(r['links']).where((l) => l['slug'] == _slug);
                          if (fresh.isNotEmpty && mounted) {
                            setState(() {
                              _link = fresh.first;
                              _ends.text = '${_link['endsAt'] ?? ''}';
                            });
                          }
                        }, 'تم تسجيل الدفعة وتمديد الاشتراك'),
                child: const Text('تسجيل دفعة وتمديد'),
              ),
              for (final p in subs)
                Padding(
                  padding: const EdgeInsets.only(top: 6),
                  child: Text('${formatDateTime('${p['createdAt']}')} · ${p['months']} شهر · ${p['amount']} ج.م · ${p['coveredFrom']} → ${p['coveredThrough']}${'${p['note'] ?? ''}'.isEmpty ? '' : ' · ${p['note']}'}', style: const TextStyle(color: kMuted, fontSize: 11.5)),
                ),
            ]),
          _card('مفتاح الربط (API)', [
            Text(key != null ? 'المفتاح الحالي بيبدأ بـ ${key['prefix']}… · اتعمل ${formatDateTime('${key['createdAt']}')} · آخر استخدام: ${key['lastUsedAt'] != null ? formatDateTime('${key['lastUsedAt']}') : 'لم يُستخدم بعد'}' : 'مفيش مفتاح للمحل ده.', style: const TextStyle(color: kMuted, fontSize: 12.5, height: 1.6)),
            if (_fresh != null)
              Container(
                margin: const EdgeInsets.only(top: 8),
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(color: const Color(0xFFFFF6E0), borderRadius: BorderRadius.circular(12)),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  const Text('انسخ المفتاح دلوقتي، مش هيظهر تاني:', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5)),
                  Row(children: [
                    Expanded(child: SelectableText(_fresh!, textDirection: TextDirection.ltr, style: const TextStyle(fontSize: 12, fontFamily: 'monospace'))),
                    IconButton(
                      icon: const Icon(Icons.copy_rounded, size: 18),
                      onPressed: () {
                        Clipboard.setData(ClipboardData(text: _fresh!));
                        _toast('تم النسخ');
                      },
                    ),
                  ]),
                ]),
              ),
            const SizedBox(height: 8),
            Wrap(spacing: 8, children: [
              FilledButton(
                onPressed: _busy
                    ? null
                    : () async {
                        if (key != null && !await _confirm('تجديد المفتاح؟', 'المفتاح القديم هيقف فورًا.')) return;
                        await _do(() async => _fresh = await _repo.createCashierKey(_slug), key != null ? 'اتجدد المفتاح' : 'اتعمل المفتاح');
                      },
                child: Text(key != null ? 'تجديد المفتاح' : 'إنشاء مفتاح'),
              ),
              if (key != null)
                OutlinedButton(
                  onPressed: _busy
                      ? null
                      : () async {
                          if (!await _confirm('إلغاء المفتاح؟', 'أي كاشير بيستخدمه هيقف.')) return;
                          await _do(() async {
                            await _repo.revokeCashierKey(_slug);
                            _fresh = null;
                          }, 'اتلغى المفتاح');
                        },
                  child: const Text('إلغاء المفتاح'),
                ),
            ]),
          ]),
          _card('سجل المزامنة', [
            if (t == null && _error == null) const Center(child: CircularProgressIndicator()),
            if (_error != null) Text(errorText(_error), style: const TextStyle(color: kSale)),
            if (t != null && log.isEmpty) const Text('لسه مفيش عمليات.', style: TextStyle(color: kMuted)),
            for (final l in log) ...[
              ListTile(
                contentPadding: EdgeInsets.zero,
                dense: true,
                leading: Icon(l['ok'] == true || l['ok'] == 1 ? Icons.check_circle_rounded : Icons.error_rounded, color: l['ok'] == true || l['ok'] == 1 ? kOk : kSale, size: 20),
                title: Text('${l['source'] == 'file' ? 'ملف' : 'API'} · ${l['kind'] == 'stock' ? 'مخزون' : l['kind'] == 'sale' ? 'بيع' : 'مرتجع'} · تحدّث ${l['updated']} · متخطّى ${l['unmatched']}', style: const TextStyle(fontSize: 12.5)),
                subtitle: Text('${formatDateTime('${l['createdAt']}')}${'${l['message'] ?? ''}'.isEmpty ? '' : ' · ${l['message']}'}', style: const TextStyle(fontSize: 11)),
                onTap: () async {
                  final id = '${l['id']}';
                  if (_openLog == id) {
                    setState(() => _openLog = null);
                    return;
                  }
                  setState(() {
                    _openLog = id;
                    _logDetails = null;
                  });
                  try {
                    final r = await _repo.cashierLogDetails(_slug, _n(l['id']).toInt());
                    if (mounted) setState(() => _logDetails = _m(r['details']));
                  } catch (_) {
                    if (mounted) setState(() => _logDetails = {});
                  }
                },
              ),
              if (_openLog == '${l['id']}' && _logDetails != null)
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(8),
                  margin: const EdgeInsets.only(bottom: 6),
                  decoration: BoxDecoration(color: kBg, borderRadius: BorderRadius.circular(10)),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    for (final c in _l(_logDetails!['changes'])) Text('${c['name']}${c['size'] != null ? ' / ${c['size']}' : ''}:  ${c['from']} ← ${c['to']}', style: const TextStyle(fontSize: 11.5)),
                    for (final k in _l(_logDetails!['skipped'])) Text('تخطّي ${k['label'] ?? k['ref'] ?? k['line']}', style: const TextStyle(fontSize: 11.5, color: kMuted)),
                    if (_l(_logDetails!['changes']).isEmpty && _l(_logDetails!['skipped']).isEmpty) const Text('لا توجد تفاصيل.', style: TextStyle(fontSize: 11.5, color: kMuted)),
                  ]),
                ),
            ],
            const SizedBox(height: 4),
            const Text('استيراد المخزون من ملف Excel متاح من لوحة الويب.', style: TextStyle(color: kMuted, fontSize: 11.5)),
          ]),
        ],
      ),
    );
  }
}
