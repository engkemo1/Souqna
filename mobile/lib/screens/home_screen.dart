import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/store.dart';
import '../widgets/app_states.dart';
import '../widgets/cart_button.dart';
import '../widgets/store_card.dart';
import 'my_orders_screen.dart';
import 'store_screen.dart';

/// Marketplace: the list of stores. Store owners use their own app, not this one.
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  late Future<List<Store>> _stores;

  @override
  void initState() {
    super.initState();
    _stores = context.read<Repository>().marketplaceStores();
  }

  Future<void> _reload() async {
    setState(() {
      _stores = context.read<Repository>().marketplaceStores();
    });
    await _stores;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Twist Store'),
        actions: [
          IconButton(
            tooltip: 'طلباتي',
            icon: const Icon(Icons.receipt_long_outlined),
            onPressed: () => Navigator.of(context).push(
              MaterialPageRoute(builder: (_) => const MyOrdersScreen()),
            ),
          ),
          const CartButton(),
        ],
      ),
      body: FutureBuilder<List<Store>>(
        future: _stores,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const LoadingView();
          }
          if (snapshot.hasError) {
            return ErrorView(message: errorText(snapshot.error), onRetry: _reload);
          }
          final stores = snapshot.data ?? const <Store>[];
          if (stores.isEmpty) {
            return const EmptyView(message: 'مفيش محلات متاحة دلوقتي', icon: Icons.storefront_outlined);
          }
          return RefreshIndicator(
            onRefresh: _reload,
            child: ListView.separated(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.all(16),
              itemCount: stores.length,
              separatorBuilder: (_, __) => const SizedBox(height: 14),
              itemBuilder: (context, i) {
                final store = stores[i];
                return StoreCard(
                  store: store,
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(
                      builder: (_) => StoreScreen(
                        slug: store.slug,
                        fallbackName: store.name.pick(),
                      ),
                    ),
                  ),
                );
              },
            ),
          );
        },
      ),
    );
  }
}
