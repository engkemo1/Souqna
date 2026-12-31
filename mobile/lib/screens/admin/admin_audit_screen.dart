import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';

String _t(Object? v) => v == null ? '' : v.toString();

/// Every change made from the admin panel: when, what, by whom, and whether it worked.
class AdminAuditScreen extends StatefulWidget {
  const AdminAuditScreen({super.key});

  @override
  State<AdminAuditScreen> createState() => _AdminAuditScreenState();
}

class _AdminAuditScreenState extends State<AdminAuditScreen> {
  late Future<List<Map<String, dynamic>>> _future = context.read<AdminRepository>().auditLog();
  String _term = '';

  Future<void> _refresh() async {
    final next = context.read<AdminRepository>().auditLog();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  (String, Color) _kind(String m) {
    switch (m.toUpperCase()) {
      case 'POST':
        return ('إضافة', kOk);
      case 'DELETE':
        return ('مسح', kSale);
      default:
        return ('تعديل', kNavy);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'سجل الحركات', subtitle: 'كل تعديل من الأدمن'),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 12, 14, 4),
            child: TextField(
              decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'دوّر في المسار أو اسم الشخص أو الحقل', isDense: true),
              onChanged: (v) => setState(() => _term = v.trim().toLowerCase()),
            ),
          ),
          Expanded(
            child: FutureBuilder<List<Map<String, dynamic>>>(
              future: _future,
              builder: (context, snap) {
                if (snap.connectionState != ConnectionState.done) return const LoadingView();
                if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
                final items = snap.requireData.where((i) => _term.isEmpty || '${_t(i['path'])} ${_t(i['actor'])} ${_t(i['fields'])}'.toLowerCase().contains(_term)).toList();
                if (items.isEmpty) return const EmptyState(icon: Icons.history_rounded, title: 'مفيش حركات', body: 'أي تعديل هتعمله من الأدمن هيظهر هنا.');
                return RefreshIndicator(
                  onRefresh: _refresh,
                  child: ListView.separated(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.fromLTRB(14, 8, 14, 30),
                    itemCount: items.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 8),
                    itemBuilder: (context, i) {
                      final it = items[i];
                      final (label, color) = _kind(_t(it['method']));
                      final failed = ((it['status'] as num?) ?? 200) >= 400;
                      final actor = _t(it['actor']);
                      final fields = _t(it['fields']);
                      return Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(children: [
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                decoration: BoxDecoration(color: color.withValues(alpha: .12), borderRadius: BorderRadius.circular(8)),
                                child: Text(label, style: TextStyle(color: color, fontWeight: FontWeight.w800, fontSize: 12)),
                              ),
                              if (failed) ...[
                                const SizedBox(width: 6),
                                Text('فشل ${_t(it['status'])}', style: const TextStyle(color: kSale, fontWeight: FontWeight.w800, fontSize: 12)),
                              ],
                              const Spacer(),
                              Text(formatDateTime(_t(it['at'])), style: const TextStyle(color: kMuted, fontSize: 11.5)),
                            ]),
                            const SizedBox(height: 6),
                            Text(_t(it['path']), textDirection: TextDirection.ltr, style: const TextStyle(fontSize: 12.5, fontFamily: 'monospace')),
                            if (actor.isNotEmpty || fields.isNotEmpty)
                              Padding(
                                padding: const EdgeInsets.only(top: 4),
                                child: Text([if (actor.isNotEmpty) actor, if (fields.isNotEmpty) 'حقول: $fields'].join(' · '), style: const TextStyle(color: kMuted, fontSize: 12)),
                              ),
                          ],
                        ),
                      );
                    },
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}
