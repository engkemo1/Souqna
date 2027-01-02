import 'package:flutter/material.dart';
import '../widgets/app_chrome.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/store.dart';
import '../widgets/app_states.dart';
import '../widgets/cart_button.dart';
import '../widgets/empty_state.dart';
import '../widgets/page_hero.dart';
import '../widgets/store_card.dart';
import '../theme.dart';
import 'near_screen.dart';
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
  int _located = 0;

  @override
  void initState() {
    super.initState();
    context.read<Repository>().locatedShops().then((n) {
      if (mounted) setState(() => _located = n);
    }, onError: (_) {});
  }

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
              if (_located >= 3)
                ListTile(
                  tileColor: Colors.white,
                  leading: const Icon(Icons.near_me_rounded, color: kOrange),
                  title: const Text('شوف الأقرب ليك ومين فاتح دلوقتي', style: TextStyle(fontWeight: FontWeight.w700, color: kNavy, fontSize: 14.5)),
                  trailing: const Icon(Icons.chevron_right_rounded, color: kMuted),
                  onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const NearScreen())),
                ),
              Expanded(
                child: stores.isEmpty
                    ? const EmptyState(icon: Icons.storefront_outlined, title: 'مفيش محل بالاسم ده')
                    : RefreshIndicator(
                        onRefresh: _reload,
                        child: ListView.separated(
                          physics: const AlwaysScrollableScrollPhysics(),
                          padding: const EdgeInsets.all(16),
                          itemCount: stores.length + 1,
                          separatorBuilder: (_, __) => const SizedBox(height: 14),
                          itemBuilder: (context, i) {
                            if (i == 0) {
                              return PageHero(title: 'كل المحلات اللي حواليك', sub: 'ادخل أي محل واطلب من بيتك. ${all.length} محل على تويست.', art: 'st-owner-orders');
                            }
                            final store = stores[i - 1];
                            return StoreCard(
                              store: store,
                              onTap: () => Navigator.of(context).push(
                                MaterialPageRoute(builder: (_) => StoreScreen(slug: store.slug, fallbackName: store.name.pick())),
                              ),
                            );
                          },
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
