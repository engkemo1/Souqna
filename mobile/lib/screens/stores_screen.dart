import 'package:flutter/material.dart';
import '../widgets/app_chrome.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/store.dart';
import '../widgets/app_states.dart';
import '../widgets/cart_button.dart';
import '../widgets/empty_state.dart';
import '../widgets/store_card.dart';
import 'store_screen.dart';

/// "محلات بنها": every shop on Twist, like the website's shops page.
class StoresScreen extends StatefulWidget {
  const StoresScreen({super.key});

  @override
  State<StoresScreen> createState() => _StoresScreenState();
}

class _StoresScreenState extends State<StoresScreen> {
  late Future<List<Store>> _future = context.read<Repository>().marketplaceStores();
  final _search = TextEditingController();
  String _term = '';

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<void> _reload() async {
    final repo = context.read<Repository>()..forget();
    final next = repo.marketplaceStores();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: brandAppBar(title: const Text('المحلات'), actions: const [CartButton()]),
      body: FutureBuilder<List<Store>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _reload);
          final all = snap.requireData;
          final stores = all.where((s) => _term.isEmpty || s.name.pick().contains(_term) || s.tagline.pick().contains(_term)).toList();
          return Column(
            children: [
              Container(
                color: Colors.white,
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 12),
                child: TextField(
                  controller: _search,
                  onChanged: (v) => setState(() => _term = v.trim()),
                  decoration: const InputDecoration(hintText: 'ابحث عن محل', prefixIcon: Icon(Icons.search)),
                ),
              ),
              Expanded(
                child: stores.isEmpty
                    ? const EmptyState(icon: Icons.storefront_outlined, title: 'مفيش محل بالاسم ده')
                    : RefreshIndicator(
                        onRefresh: _reload,
                        child: ListView.separated(
                          physics: const AlwaysScrollableScrollPhysics(),
                          padding: const EdgeInsets.all(16),
                          itemCount: stores.length,
                          separatorBuilder: (_, __) => const SizedBox(height: 14),
                          itemBuilder: (context, i) => StoreCard(
                            store: stores[i],
                            onTap: () => Navigator.of(context).push(
                              MaterialPageRoute(
                                builder: (_) => StoreScreen(slug: stores[i].slug, fallbackName: stores[i].name.pick()),
                              ),
                            ),
                          ),
                        ),
                      ),
              ),
            ],
          );
        },
      ),
    );
  }
}
