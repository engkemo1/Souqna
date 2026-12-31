import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

String _t(Object? v) => v == null ? '' : v.toString();
List<Map<String, dynamic>> _l(Object? v) => v is List ? [for (final e in v) if (e is Map) Map<String, dynamic>.from(e)] : const [];
Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

const _levels = [('none', 'ممنوع'), ('view', 'مشاهدة'), ('edit', 'تعديل')];

/// Staff accounts for the web panel: who can sign in there and what each person may see or change.
class AdminStaffScreen extends StatefulWidget {
  const AdminStaffScreen({super.key});

  @override
  State<AdminStaffScreen> createState() => _AdminStaffScreenState();
}

class _AdminStaffScreenState extends State<AdminStaffScreen> {
  late Future<Map<String, dynamic>> _future = context.read<AdminRepository>().staffUsers();

  Future<void> _refresh() async {
    final next = context.read<AdminRepository>().staffUsers();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  Future<void> _edit(List<Map<String, dynamic>> sections, [Map<String, dynamic>? user]) async {
    final saved = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => _StaffSheet(sections: sections, user: user),
    );
    if (saved == true) _refresh();
  }

  Future<void> _toggle(Map<String, dynamic> u, bool on) async {
    try {
      await context.read<AdminRepository>().updateStaff((u['id'] as num).toInt(), {'active': on});
      _refresh();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  Future<void> _delete(Map<String, dynamic> u) async {
    final repo = context.read<AdminRepository>();
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('مسح الحساب؟'),
        content: Text('هيتمسح حساب ${_t(u['username'])} نهائي، ومش هيقدر يدخل تاني.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')),
          TextButton(onPressed: () => Navigator.pop(d, true), child: const Text('امسح', style: TextStyle(color: kSale))),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    try {
      await repo.deleteStaff((u['id'] as num).toInt());
      _refresh();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  String _summary(Map<String, dynamic> u, List<Map<String, dynamic>> sections) {
    if (_t(u['role']) == 'owner') return 'مالك: كل الصلاحيات';
    final p = _m(u['perms']);
    if (p['*'] != null && p.length == 1) return p['*'] == 'edit' ? 'تعديل في كل الأقسام' : 'مشاهدة كل الأقسام';
    final names = [for (final s in sections) if (p[s['key']] != null && p[s['key']] != 'none') _t(s['label']).split(' ').first];
    return names.isEmpty ? 'مفيش صلاحيات' : names.take(4).join('، ') + (names.length > 4 ? ' +${names.length - 4}' : '');
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<Map<String, dynamic>>(
      future: _future,
      builder: (context, snap) {
        final ready = snap.connectionState == ConnectionState.done && !snap.hasError;
        final data = ready ? snap.requireData : const <String, dynamic>{};
        final sections = _l(data['sections']);
        final users = _l(data['users']);
        return Scaffold(
          backgroundColor: kBg,
          appBar: navyAppBar(title: 'الموظفين والصلاحيات', subtitle: 'دخول لوحة الويب'),
          floatingActionButton: ready
              ? FloatingActionButton.extended(backgroundColor: kOrange, foregroundColor: Colors.white, onPressed: () => _edit(sections), icon: const Icon(Icons.person_add_alt_1_rounded), label: const Text('موظف جديد'))
              : null,
          body: () {
            if (snap.connectionState != ConnectionState.done) return const LoadingView();
            if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
            return RefreshIndicator(
              onRefresh: _refresh,
              child: ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.fromLTRB(14, 12, 14, 110),
                children: [
                  Container(
                    padding: const EdgeInsets.all(12),
                    margin: const EdgeInsets.only(bottom: 12),
                    decoration: BoxDecoration(color: const Color(0xFFFFF7ED), borderRadius: BorderRadius.circular(14)),
                    child: const Text('الحسابات دي بتدخل بيها من لوحة الويب. صلاحية «مشاهدة» تشوف بس، و«تعديل» تغيّر كمان. أي قسم مش مذكور ممنوع.', style: TextStyle(fontSize: 12.5, height: 1.6)),
                  ),
                  if (users.isEmpty) const Padding(padding: EdgeInsets.all(40), child: Center(child: Text('لسه مفيش موظفين.', style: TextStyle(color: kMuted)))),
                  for (final u in users)
                    Opacity(
                      opacity: u['active'] == true ? 1 : .55,
                      child: Container(
                        margin: const EdgeInsets.only(bottom: 10),
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Row(children: [
                            Expanded(
                              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                Text(_t(u['name']).isNotEmpty ? _t(u['name']) : _t(u['username']), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15.5, color: kNavy)),
                                Text(_t(u['username']), textDirection: TextDirection.ltr, style: const TextStyle(color: kMuted, fontSize: 12.5)),
                              ]),
                            ),
                            Switch(value: u['active'] == true, activeThumbColor: kOrange, onChanged: (v) => _toggle(u, v)),
                          ]),
                          const SizedBox(height: 4),
                          Text(_summary(u, sections), style: const TextStyle(fontSize: 13)),
                          Text(_t(u['lastLogin']).isEmpty ? 'لسه ما دخلش' : 'آخر دخول: ${formatDateTime(_t(u['lastLogin']))}', style: const TextStyle(color: kMuted, fontSize: 12)),
                          Row(children: [
                            TextButton.icon(onPressed: () => _edit(sections, u), icon: const Icon(Icons.edit_outlined, size: 18), label: const Text('تعديل')),
                            TextButton.icon(onPressed: () => _delete(u), icon: const Icon(Icons.delete_outline, size: 18, color: kSale), label: const Text('مسح', style: TextStyle(color: kSale))),
                          ]),
                        ]),
                      ),
                    ),
                ],
              ),
            );
          }(),
        );
      },
    );
  }
}

class _StaffSheet extends StatefulWidget {
  const _StaffSheet({required this.sections, this.user});

  final List<Map<String, dynamic>> sections;
  final Map<String, dynamic>? user;

  @override
  State<_StaffSheet> createState() => _StaffSheetState();
}

class _StaffSheetState extends State<_StaffSheet> {
  final _username = TextEditingController();
  final _name = TextEditingController();
  final _password = TextEditingController();
  String _role = 'staff';
  final Map<String, String> _perms = {};
  bool _busy = false;
  String? _error;

  bool get _editing => widget.user != null;

  @override
  void initState() {
    super.initState();
    final u = widget.user;
    if (u == null) return;
    _username.text = _t(u['username']);
    _name.text = _t(u['name']);
    _role = _t(u['role']) == 'owner' ? 'owner' : 'staff';
    _m(u['perms']).forEach((k, v) => _perms[k] = _t(v));
  }

  @override
  void dispose() {
    _username.dispose();
    _name.dispose();
    _password.dispose();
    super.dispose();
  }

  String _level(String key) => _perms[key] ?? _perms['*'] ?? 'none';

  void _all(String level) => setState(() {
        _perms
          ..clear()
          ..addAll(level == 'none' ? {} : {'*': level});
      });

  void _set(String key, String level) => setState(() {
        // expand a "*" grant into explicit sections before changing one of them
        if (_perms.containsKey('*')) {
          final star = _perms.remove('*')!;
          for (final s in widget.sections) {
            _perms.putIfAbsent(_t(s['key']), () => star);
          }
        }
        if (level == 'none') {
          _perms.remove(key);
        } else {
          _perms[key] = level;
        }
      });

  Future<void> _save() async {
    final username = _username.text.trim().toLowerCase();
    final pw = _password.text;
    if (!_editing && !RegExp(r'^[a-z0-9._-]{3,32}$').hasMatch(username)) return setState(() => _error = 'اسم المستخدم: حروف إنجليزي وأرقام و . _ - بس، من ٣ لـ ٣٢ حرف.');
    if ((!_editing || pw.isNotEmpty) && pw.length < 8) return setState(() => _error = 'الباسورد لازم ٨ حروف على الأقل.');
    if (_role == 'staff' && _perms.isEmpty) return setState(() => _error = 'اختار صلاحية واحدة على الأقل، أو خليه مالك.');
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final repo = context.read<AdminRepository>();
      final body = <String, dynamic>{'name': _name.text.trim(), 'role': _role, 'perms': _role == 'owner' ? <String, String>{} : _perms, if (pw.isNotEmpty) 'password': pw};
      if (_editing) {
        await repo.updateStaff((widget.user!['id'] as num).toInt(), body);
      } else {
        await repo.createStaff({...body, 'username': username});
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

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(18, 0, 18, MediaQuery.of(context).viewInsets.bottom + 18),
      child: SingleChildScrollView(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
          Text(_editing ? 'تعديل موظف' : 'موظف جديد', style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w900, color: kNavy)),
          const SizedBox(height: 12),
          TextField(controller: _username, enabled: !_editing, textDirection: TextDirection.ltr, decoration: const InputDecoration(labelText: 'اسم المستخدم (إنجليزي)')),
          const SizedBox(height: 10),
          TextField(controller: _name, decoration: const InputDecoration(labelText: 'الاسم')),
          const SizedBox(height: 10),
          TextField(controller: _password, obscureText: true, textDirection: TextDirection.ltr, decoration: InputDecoration(labelText: _editing ? 'باسورد جديد (سيبه فاضي لو مش عايز تغيّره)' : 'الباسورد (٨ حروف على الأقل)')),
          const SizedBox(height: 14),
          SegmentedButton<String>(
            segments: const [ButtonSegment(value: 'staff', label: Text('موظف')), ButtonSegment(value: 'owner', label: Text('مالك (كل شيء)'))],
            selected: {_role},
            onSelectionChanged: (s) => setState(() => _role = s.first),
          ),
          if (_role == 'staff') ...[
            const SizedBox(height: 14),
            Row(children: [
              const Expanded(child: Text('الصلاحيات', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy))),
              TextButton(onPressed: () => _all('view'), child: const Text('مشاهدة الكل')),
              TextButton(onPressed: () => _all('none'), child: const Text('مسح الكل')),
            ]),
            for (final s in widget.sections)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 5),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(_t(s['label']), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
                  const SizedBox(height: 4),
                  SegmentedButton<String>(
                    showSelectedIcon: false,
                    style: const ButtonStyle(visualDensity: VisualDensity.compact),
                    segments: [for (final l in _levels) ButtonSegment(value: l.$1, label: Text(l.$2, style: const TextStyle(fontSize: 12)))],
                    selected: {_level(_t(s['key']))},
                    onSelectionChanged: (v) => _set(_t(s['key']), v.first),
                  ),
                ]),
              ),
          ],
          if (_error != null) Padding(padding: const EdgeInsets.only(top: 10), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700))),
          const SizedBox(height: 14),
          FilledButton(
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)),
            onPressed: _busy ? null : _save,
            child: _busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white)) : const Text('حفظ', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
          ),
        ]),
      ),
    );
  }
}
