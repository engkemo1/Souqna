import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';

/// Everyone who ordered on Twist (with or without an account): search, filter, block or unblock a number.
class AdminCustomersScreen extends StatefulWidget {
  const AdminCustomersScreen({super.key});

  @override
  State<AdminCustomersScreen> createState() => _AdminCustomersScreenState();
}

class _AdminCustomersScreenState extends State<AdminCustomersScreen> {
  final _search = TextEditingController();
  String _filter = '';
  late Future<Map<String, dynamic>> _future = _load();

  Future<Map<String, dynamic>> _load() => context.read<AdminRepository>().customers(term: _search.text.trim(), filter: _filter);

  void _reload() => setState(() => _future = _load());

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  num _n(Object? v) => v is num ? v : 0;

  @override
  Widget build(BuildContext context) {
    const filters = [('', 'الكل'), ('guests', 'من غير حساب'), ('cancelled', 'ألغوا طلبات'), ('blocked', 'محظورين')];
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'العملاء'),
      body: Column(children: [
        Container(
          color: Colors.white,
          padding: const EdgeInsets.fromLTRB(14, 10, 14, 8),
          child: TextField(
            controller: _search,
            textInputAction: TextInputAction.search,
            onSubmitted: (_) => _reload(),
            decoration: const InputDecoration(hintText: 'ابحث بالاسم أو الموبايل', prefixIcon: Icon(Icons.search, color: kMuted)),
          ),
        ),
        SizedBox(
          height: 50,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            children: [
              for (final f in filters)
                Padding(
                  padding: const EdgeInsetsDirectional.only(end: 8),
                  child: ChoiceChip(label: Text(f.$2), selected: _filter == f.$1, onSelected: (_) {
                    _filter = f.$1;
                    _reload();
                  }),
                ),
            ],
          ),
        ),
        Expanded(
          child: FutureBuilder<Map<String, dynamic>>(
            future: _future,
            builder: (context, snap) {
              if (snap.connectionState != ConnectionState.done) return const LoadingView();
              if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _reload);
              final d = snap.requireData;
              final items = (d['items'] is List ? d['items'] as List : const []).whereType<Map>().toList();
              if (items.isEmpty) return const EmptyState(icon: Icons.people_outline, title: 'مفيش عملاء', body: 'جرّب بحث أو فلتر تاني.');
              return RefreshIndicator(
                onRefresh: () async => _reload(),
                child: ListView.separated(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.fromLTRB(14, 6, 14, 100),
                  itemCount: items.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 8),
                  itemBuilder: (context, i) {
                    final c = items[i];
                    final blocked = c['blocked'] == true;
                    return Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: blocked ? kSale : kLine)),
                      child: Row(children: [
                        CircleAvatar(backgroundColor: kSurface, child: Text(((c['name'] ?? '?').toString().isEmpty ? '?' : (c['name'] as String)[0]), style: const TextStyle(color: kNavy, fontWeight: FontWeight.w800))),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text('${c['name'] ?? ''}', style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                            Text('${c['phone']} · ${c['area'] ?? ''}', style: const TextStyle(color: kMuted, fontSize: 12)),
                            Text('${_n(c['orders']).toInt()} طلب · ${formatEgp(_n(c['spent']))}${c['has_account'] == true ? ' · عنده حساب' : ''}', style: const TextStyle(color: kMuted, fontSize: 12)),
                          ]),
                        ),
                        TextButton(
                          onPressed: () async {
                            try {
                              await context.read<AdminRepository>().setCustomerBlocked('${c['phone']}', !blocked);
                              _reload();
                            } catch (e) {
                              if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
                            }
                          },
                          child: Text(blocked ? 'فكّ الحظر' : 'حظر', style: TextStyle(color: blocked ? kOk : kSale, fontWeight: FontWeight.w700)),
                        ),
                      ]),
                    );
                  },
                ),
              );
            },
          ),
        ),
      ]),
    );
  }
}
