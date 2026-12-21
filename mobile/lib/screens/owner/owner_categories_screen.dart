import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';

/// The store's sections (categories): add, rename, delete. Official sections can be hidden but not renamed.
class OwnerCategoriesScreen extends StatefulWidget {
  const OwnerCategoriesScreen({super.key});

  @override
  State<OwnerCategoriesScreen> createState() => _OwnerCategoriesScreenState();
}

class _OwnerCategoriesScreenState extends State<OwnerCategoriesScreen> {
  late Future<List<Map<String, dynamic>>> _future = context.read<Repository>().ownerCategories();

  Future<void> _refresh() async {
    final next = context.read<Repository>().ownerCategories();
    setState(() => _future = next);
    try {
      await next;
    } catch (_) {}
  }

  void _say(Object e) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));

  Future<void> _edit({Map<String, dynamic>? cat, int? parentId}) async {
    final ctl = TextEditingController(text: cat == null ? '' : ((cat['name'] as Map?)?['ar'] ?? '').toString());
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: Text(cat == null ? (parentId == null ? 'قسم جديد' : 'قسم فرعي جديد') : 'تعديل القسم'),
        content: TextField(controller: ctl, autofocus: true, decoration: const InputDecoration(labelText: 'اسم القسم')),
        actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('إلغاء')), FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('حفظ'))],
      ),
    );
    final name = ctl.text.trim();
    if (ok != true || name.isEmpty || !mounted) return;
    try {
      await context.read<Repository>().saveOwnerCategory(id: cat == null ? null : (cat['id'] as num).toInt(), name: name, parentId: parentId);
      _refresh();
    } catch (e) {
      if (mounted) _say(e);
    }
  }

  Future<void> _delete(Map<String, dynamic> cat) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('مسح القسم؟'),
        content: const Text('المنتجات جواه مش هتتمسح، هتفضل في المحل من غير قسم.'),
        actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')), TextButton(onPressed: () => Navigator.pop(d, true), child: const Text('امسح'))],
      ),
    );
    if (ok != true || !mounted) return;
    try {
      await context.read<Repository>().deleteOwnerCategory((cat['id'] as num).toInt());
      _refresh();
    } catch (e) {
      if (mounted) _say(e);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'الأقسام'),
      floatingActionButton: FloatingActionButton.extended(
        backgroundColor: kOrange,
        foregroundColor: Colors.white,
        onPressed: () => _edit(),
        icon: const Icon(LucideIcons.plus),
        label: const Text('قسم جديد'),
      ),
      body: FutureBuilder<List<Map<String, dynamic>>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
          final all = snap.requireData;
          if (all.isEmpty) return const EmptyState(icon: Icons.category_outlined, title: 'مفيش أقسام', body: 'اضغط «قسم جديد» عشان تنظّم منتجاتك.');
          final tops = all.where((c) => c['parentId'] == null).toList();
          Widget row(Map<String, dynamic> c, {bool sub = false}) => Container(
                margin: EdgeInsets.only(bottom: 8, right: sub ? 22 : 0),
                padding: const EdgeInsets.fromLTRB(14, 6, 6, 6),
                decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
                child: Row(children: [
                  Expanded(child: Text('${(c['name'] as Map?)?['ar'] ?? ''}', style: TextStyle(fontWeight: sub ? FontWeight.w600 : FontWeight.w800, color: kNavy))),
                  if (c['count'] != null) Text('${c['count']} منتج', style: const TextStyle(color: kMuted, fontSize: 12)),
                  if (c['system'] != true) IconButton(icon: const Icon(LucideIcons.pencil, size: 18), onPressed: () => _edit(cat: c, parentId: sub ? (c['parentId'] as num?)?.toInt() : null)),
                  if (!sub) IconButton(tooltip: 'قسم فرعي', icon: const Icon(LucideIcons.plus, size: 18), onPressed: () => _edit(parentId: (c['id'] as num).toInt())),
                  IconButton(icon: const Icon(LucideIcons.trash2, size: 18, color: kSale), onPressed: () => _delete(c)),
                ]),
              );
          return RefreshIndicator(
            onRefresh: _refresh,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(14, 14, 14, 100),
              children: [
                for (final t in tops) ...[
                  row(t),
                  for (final s in all.where((c) => c['parentId'] == t['id'])) row(s, sub: true),
                ],
              ],
            ),
          );
        },
      ),
    );
  }
}
