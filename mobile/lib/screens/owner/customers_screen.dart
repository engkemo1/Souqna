import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../models/owner_catalog.dart';
import '../../widgets/app_chrome.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';
import '../../util/app_links.dart';
import 'customer_screen.dart';

/// The shop's customers, with a call button and what each one spent.
class OwnerCustomersScreen extends StatefulWidget {
  const OwnerCustomersScreen({super.key});

  @override
  State<OwnerCustomersScreen> createState() => _OwnerCustomersScreenState();
}

class _OwnerCustomersScreenState extends State<OwnerCustomersScreen> {
  final _search = TextEditingController();
  late Future<OwnerCustomersPage> _future = context.read<Repository>().ownerCustomers();

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  void _load() => setState(() => _future = context.read<Repository>().ownerCustomers(term: _search.text.trim()));

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: navyAppBar(title: 'العملاء'),
      body: Column(
        children: [
          Container(
            color: Colors.white,
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 10),
            child: TextField(
              controller: _search,
              textInputAction: TextInputAction.search,
              onSubmitted: (_) => _load(),
              decoration: const InputDecoration(hintText: 'ابحث بالاسم أو الموبايل أو المدينة', prefixIcon: Icon(Icons.search, color: kMuted)),
            ),
          ),
          Expanded(
            child: FutureBuilder<OwnerCustomersPage>(
              future: _future,
              builder: (context, snap) {
                if (snap.connectionState != ConnectionState.done) return const LoadingView();
                if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _load);
                final page = snap.requireData;
                if (page.items.isEmpty) {
                  return const EmptyState(icon: Icons.people_outline, title: 'مفيش عملاء لسه', body: 'العملاء بيظهروا هنا أول ما يطلبوا من محلك.');
                }
                return ListView(
                  padding: const EdgeInsets.all(12),
                  children: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(4, 0, 4, 10),
                      child: Text('${page.total} عميل · ${page.repeat} بيرجعوا يشتروا تاني', style: const TextStyle(color: kMuted, fontWeight: FontWeight.w700)),
                    ),
                    for (final c in page.items)
                      GestureDetector(
                        onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => OwnerCustomerScreen(id: c.id, name: c.name))),
                        child: Container(
                        margin: const EdgeInsets.only(bottom: 10),
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
                        child: Row(
                          children: [
                            CircleAvatar(
                              backgroundColor: kNavy,
                              child: Text(c.name.isEmpty ? '؟' : c.name.characters.first, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800)),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(c.name, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                                  Text(
                                    [c.phone, if ((c.city ?? '').isNotEmpty) c.city!].join(' · '),
                                    textDirection: TextDirection.ltr,
                                    textAlign: TextAlign.start,
                                    style: const TextStyle(color: kMuted, fontSize: 12.5),
                                  ),
                                  Text('${c.orders} طلب · ${formatEgp(c.spent)}', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600)),
                                ],
                              ),
                            ),
                            IconButton(
                              tooltip: 'اتصل',
                              onPressed: () => openAppLink(context, 'tel:${c.phone}', external: true),
                              icon: const Icon(Icons.phone_outlined, color: kNavy),
                            ),
                          ],
                        ),
                      ),
                      ),
                  ],
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}
