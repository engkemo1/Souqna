import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';

String _t(Object? v) => v == null ? '' : v.toString();
int _i(Object? v) => v is num ? v.toInt() : (int.tryParse(_t(v)) ?? 0);
List<Map<String, dynamic>> _l(Object? v) => v is List ? [for (final e in v) if (e is Map) Map<String, dynamic>.from(e)] : const [];

/// Support tools for the wheel: who spun and won what (cancel the coupon or give another try), and the blocked numbers.
class AdminWheelLog extends StatefulWidget {
  const AdminWheelLog({super.key, required this.blocked, required this.onChanged});

  final List<Map<String, dynamic>> blocked;
  final VoidCallback onChanged;

  @override
  State<AdminWheelLog> createState() => _AdminWheelLogState();
}

class _AdminWheelLogState extends State<AdminWheelLog> {
  late Future<List<Map<String, dynamic>>> _future = _load();
  String _phone = '';

  Future<List<Map<String, dynamic>>> _load() async {
    final r = await context.read<AdminRepository>().adminCall('GET', '/wheel/spins', query: {'limit': '40', if (_phone.isNotEmpty) 'phone': _phone});
    return _l(r is Map ? r['items'] : null);
  }

  Future<void> _do(String method, String path, String done, {Object? body, bool parent = false}) async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      await context.read<AdminRepository>().adminCall(method, path, body: body);
      messenger.showSnackBar(SnackBar(content: Text(done)));
      if (!mounted) return;
      setState(() {
        _future = _load();
      });
      if (parent) widget.onChanged();
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  Future<void> _block([String phone = '']) async {
    final c = TextEditingController(text: phone);
    final note = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('حظر رقم من العجلة'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(controller: c, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: 'الموبايل')),
          const SizedBox(height: 10),
          TextField(controller: note, maxLength: 120, decoration: const InputDecoration(labelText: 'السبب (اختياري)', counterText: '')),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('رجوع')),
          FilledButton(style: FilledButton.styleFrom(backgroundColor: kSale, minimumSize: const Size(90, 44)), onPressed: () => Navigator.pop(d, true), child: const Text('احظر')),
        ],
      ),
    );
    if (ok != true || !mounted || c.text.trim().isEmpty) return;
    await _do('POST', '/wheel/blocked', 'اتحظر من العجلة', body: {'phone': c.text.trim(), 'note': note.text.trim()}, parent: true);
  }

  Widget _spin(Map<String, dynamic> s) {
    final code = _t(s['code']);
    final voided = s['voided'] == true;
    final used = _i(s['usage_count']) > 0;
    final state = voided ? 'ملغي' : (used ? 'اتستخدم' : (code.isEmpty ? '' : 'لسه'));
    return ListTile(
      dense: true,
      contentPadding: const EdgeInsetsDirectional.only(start: 14, end: 4),
      title: Text('${_t(s['label'])}${code.isEmpty ? '' : ' · $code'}', maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontWeight: FontWeight.w800, color: kNavy, decoration: voided ? TextDecoration.lineThrough : null)),
      subtitle: Text([_t(s['phone']), formatDateTime(serverTimeIso(_t(s['created_at']))), state].where((e) => e.isNotEmpty).join(' · '), style: const TextStyle(fontSize: 12)),
      trailing: PopupMenuButton<String>(
        onSelected: (a) {
          if (a == 'void') _do('POST', '/wheel/spins/${_i(s['id'])}/void', 'اتلغى الكوبون', parent: true);
          if (a == 'reset') _do('POST', '/wheel/spins/${_i(s['id'])}/reset', 'يقدر يلف تاني', parent: true);
          if (a == 'block') _block(_t(s['phone']));
        },
        itemBuilder: (_) => [
          if (code.isNotEmpty && !voided && !used) const PopupMenuItem(value: 'void', child: Text('الغي الكوبون')),
          if (!used) const PopupMenuItem(value: 'reset', child: Text('خلّيه يلف تاني')),
          const PopupMenuItem(value: 'block', child: Text('احظر الرقم')),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(top: 12),
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
        child: Theme(
          data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
          child: Material(
            color: Colors.transparent,
            child: Column(children: [
              ExpansionTile(
                leading: const Icon(Icons.history_rounded, color: kNavy),
                title: const Text('سجل اللفّات', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(14, 0, 14, 6),
                    child: TextField(
                      keyboardType: TextInputType.phone,
                      textInputAction: TextInputAction.search,
                      decoration: const InputDecoration(isDense: true, prefixIcon: Icon(Icons.search), hintText: 'ابحث برقم الموبايل'),
                      onSubmitted: (v) => setState(() {
                        _phone = v.trim();
                        _future = _load();
                      }),
                    ),
                  ),
                  FutureBuilder<List<Map<String, dynamic>>>(
                    future: _future,
                    builder: (_, snap) {
                      if (snap.connectionState != ConnectionState.done) return const Padding(padding: EdgeInsets.all(16), child: LoadingView());
                      if (snap.hasError) {
                        return ErrorView(
                          message: errorText(snap.error),
                          onRetry: () => setState(() {
                            _future = _load();
                          }),
                        );
                      }
                      final items = snap.requireData;
                      if (items.isEmpty) return const Padding(padding: EdgeInsets.all(18), child: Text('مفيش لفّات.', style: TextStyle(color: kMuted)));
                      return Column(children: [for (final s in items) _spin(s)]);
                    },
                  ),
                ],
              ),
              const Divider(height: 1, color: kLine),
              ExpansionTile(
                leading: const Icon(Icons.block_rounded, color: kSale),
                title: Text('الأرقام المحظورة (${widget.blocked.length})', style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                children: [
                  for (final b in widget.blocked)
                    ListTile(
                      dense: true,
                      title: Text(_t(b['phone']), style: const TextStyle(fontWeight: FontWeight.w700)),
                      subtitle: _t(b['note']).isEmpty ? null : Text(_t(b['note'])),
                      trailing: TextButton(onPressed: () => _do('DELETE', '/wheel/blocked/${_t(b['phone'])}', 'اتشال الحظر', parent: true), child: const Text('شيل الحظر')),
                    ),
                  Padding(padding: const EdgeInsets.fromLTRB(14, 0, 14, 12), child: OutlinedButton.icon(onPressed: _block, icon: const Icon(Icons.add, size: 18), label: const Text('احظر رقم'))),
                ],
              ),
            ]),
          ),
        ),
      );
}
