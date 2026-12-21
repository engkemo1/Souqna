import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

/// Platform sections: see how many products each holds and show or hide it on the marketplace.
class AdminDepartmentsScreen extends StatefulWidget {
  const AdminDepartmentsScreen({super.key});

  @override
  State<AdminDepartmentsScreen> createState() => _AdminDepartmentsScreenState();
}

class _AdminDepartmentsScreenState extends State<AdminDepartmentsScreen> {
  late Future<List<Map<String, dynamic>>> _future = context.read<AdminRepository>().departments();

  Future<void> _refresh() async {
    final next = context.read<AdminRepository>().departments();
    setState(() => _future = next);
    try {
      await next;
    } catch (_) {}
  }

  String _name(Map d) {
    final n = d['name'];
    if (n is Map) return '${n['ar'] ?? n['en'] ?? ''}';
    return '${d['name_ar'] ?? n ?? d['slug'] ?? ''}';
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'الأقسام'),
      body: FutureBuilder<List<Map<String, dynamic>>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
          final all = snap.requireData;
          final tops = all.where((d) => (d['parent'] ?? d['parent_slug']) == null || '${d['parent'] ?? d['parent_slug']}'.isEmpty).toList();
          Widget row(Map<String, dynamic> d, bool sub) => Container(
                margin: EdgeInsets.only(bottom: 8, right: sub ? 22 : 0),
                padding: const EdgeInsets.fromLTRB(14, 4, 6, 4),
                decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
                child: Row(children: [
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(_name(d), style: TextStyle(fontWeight: sub ? FontWeight.w600 : FontWeight.w800, color: kNavy)),
                      Text('${d['products_count'] ?? 0} منتج', style: const TextStyle(color: kMuted, fontSize: 12)),
                    ]),
                  ),
                  Switch(
                    value: d['active'] == true || d['active'] == 1,
                    activeThumbColor: kOrange,
                    onChanged: (v) async {
                      try {
                        await context.read<AdminRepository>().setDepartmentActive((d['id'] as num).toInt(), v);
                        _refresh();
                      } catch (e) {
                        if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
                      }
                    },
                  ),
                ]),
              );
          return RefreshIndicator(
            onRefresh: _refresh,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(14, 14, 14, 100),
              children: [
                for (final t in tops) ...[
                  row(t, false),
                  for (final s in all.where((d) => '${d['parent'] ?? d['parent_slug'] ?? ''}' == '${t['slug']}')) row(s, true),
                ],
              ],
            ),
          );
        },
      ),
    );
  }
}
