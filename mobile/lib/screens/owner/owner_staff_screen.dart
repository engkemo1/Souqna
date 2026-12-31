import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

const _perms = {
  'orders': ('الطلبات والعملاء', 'يرد على الطلبات والمرتجعات والعملاء والتقييمات'),
  'catalog': ('المنتجات', 'يرفع المنتجات والصور والأقسام'),
  'manager': ('مدير', 'كل حاجة ما عدا إدارة الموظفين'),
};

/// «الموظفين»: the owner adds people who sign in with their own email and see only what their role allows.
class OwnerStaffScreen extends StatefulWidget {
  const OwnerStaffScreen({super.key});

  @override
  State<OwnerStaffScreen> createState() => _OwnerStaffScreenState();
}

class _OwnerStaffScreenState extends State<OwnerStaffScreen> {
  late Future<List<Map<String, dynamic>>> _future = _load();

  Future<List<Map<String, dynamic>>> _load() => context.read<Repository>().staffList();

  void _reload() => setState(() {
    _future = _load();
  });

  Future<void> _run(Future<void> Function() job) async {
    try {
      await job();
      _reload();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  Future<void> _add() async {
    final name = TextEditingController();
    final email = TextEditingController();
    final pass = TextEditingController();
    var perm = 'orders';
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setS) => AlertDialog(
          title: const Text('موظف جديد'),
          content: SingleChildScrollView(
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              TextField(controller: name, decoration: const InputDecoration(labelText: 'الاسم')),
              const SizedBox(height: 8),
              TextField(controller: email, keyboardType: TextInputType.emailAddress, textDirection: TextDirection.ltr, decoration: const InputDecoration(labelText: 'الإيميل (للدخول)')),
              const SizedBox(height: 8),
              TextField(controller: pass, textDirection: TextDirection.ltr, decoration: const InputDecoration(labelText: 'باسورد مؤقت (8 حروف أو أكتر)', helperText: 'هيطلب منه يغيّره أول دخول')),
              const SizedBox(height: 10),
              RadioGroup<String>(
                groupValue: perm,
                onChanged: (v) => setS(() => perm = v ?? perm),
                child: Column(children: [
                  for (final e in _perms.entries)
                    RadioListTile<String>(
                      contentPadding: EdgeInsets.zero,
                      value: e.key,
                      title: Text(e.value.$1, style: const TextStyle(fontWeight: FontWeight.w700)),
                      subtitle: Text(e.value.$2, style: const TextStyle(fontSize: 12)),
                    ),
                ]),
              ),
            ]),
          ),
          actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')), FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('إضافة'))],
        ),
      ),
    );
    if (ok != true) return;
    await _run(() => context.read<Repository>().addStaff({'name': name.text.trim(), 'email': email.text.trim().toLowerCase(), 'password': pass.text, 'perm': perm}));
  }

  Future<void> _resetPassword(Map<String, dynamic> s) async {
    final pass = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('باسورد جديد لـ ${s['name']}'),
        content: TextField(controller: pass, textDirection: TextDirection.ltr, decoration: const InputDecoration(labelText: 'باسورد مؤقت (8 حروف أو أكتر)')),
        actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')), FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('حفظ'))],
      ),
    );
    if (ok != true) return;
    await _run(() => context.read<Repository>().updateStaff(s['id'] as int, {'password': pass.text}));
  }

  Future<void> _remove(Map<String, dynamic> s) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('تشيل ${s['name']}؟'),
        content: const Text('هيتسجل خروجه فورًا ومش هيقدر يدخل تاني.'),
        actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('لأ')), FilledButton(style: FilledButton.styleFrom(backgroundColor: kSale), onPressed: () => Navigator.pop(ctx, true), child: const Text('شيله'))],
      ),
    );
    if (ok != true) return;
    await _run(() => context.read<Repository>().deleteStaff(s['id'] as int));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'الموظفين', subtitle: 'كل واحد بحسابه وصلاحياته'),
      floatingActionButton: FloatingActionButton.extended(onPressed: _add, backgroundColor: kOrange, foregroundColor: Colors.white, icon: const Icon(Icons.person_add_alt_1), label: const Text('موظف جديد')),
      body: FutureBuilder<List<Map<String, dynamic>>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _reload);
          final items = snap.data ?? const [];
          if (items.isEmpty) return const EmptyView(message: 'لسه مفيش موظفين. ضيف أول واحد وهو يدخل بإيميله وباسورده.');
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 100),
            children: [
              for (final s in items)
                Container(
                  margin: const EdgeInsets.only(bottom: 10),
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Expanded(child: Text('${s['name']}', style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 15.5))),
                      Switch(value: s['active'] == true, activeThumbColor: kOk, onChanged: (v) => _run(() => context.read<Repository>().updateStaff(s['id'] as int, {'active': v}))),
                    ]),
                    Text('${s['email']}', textDirection: TextDirection.ltr, style: const TextStyle(color: kMuted, fontSize: 12.5)),
                    const SizedBox(height: 8),
                    Wrap(spacing: 8, crossAxisAlignment: WrapCrossAlignment.center, children: [
                      for (final e in _perms.entries)
                        ChoiceChip(
                          label: Text(e.value.$1),
                          selected: s['perm'] == e.key,
                          onSelected: (_) => _run(() => context.read<Repository>().updateStaff(s['id'] as int, {'perm': e.key})),
                        ),
                    ]),
                    const SizedBox(height: 4),
                    Row(children: [
                      TextButton.icon(onPressed: () => _resetPassword(s), icon: const Icon(Icons.key_outlined, size: 18), label: const Text('باسورد جديد')),
                      const Spacer(),
                      IconButton(onPressed: () => _remove(s), icon: const Icon(Icons.delete_outline_rounded, color: kSale)),
                    ]),
                  ]),
                ),
            ],
          );
        },
      ),
    );
  }
}
