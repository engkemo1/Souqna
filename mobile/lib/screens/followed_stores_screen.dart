import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../theme.dart';
import '../widgets/app_chrome.dart';
import '../widgets/app_states.dart';
import '../widgets/empty_state.dart';
import 'store_screen.dart';

/// "محلات بتتابعها": the shops the signed-in shopper follows.
class FollowedStoresScreen extends StatefulWidget {
  const FollowedStoresScreen({super.key});

  @override
  State<FollowedStoresScreen> createState() => _FollowedStoresScreenState();
}

class _FollowedStoresScreenState extends State<FollowedStoresScreen> {
  List<({String slug, String name})>? _stores;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final stores = await context.read<Repository>().buyerFollows();
      if (mounted) {
        setState(() {
          _stores = stores;
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    }
  }

  Future<void> _unfollow(String slug) async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      await context.read<Repository>().setBuyerFollow(slug, false);
      if (mounted) setState(() => _stores = _stores?.where((s) => s.slug != slug).toList());
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: brandAppBar(title: const Text('محلات بتتابعها')),
        body: _body(),
      );

  Widget _body() {
    final stores = _stores;
    if (stores == null) {
      return _error == null ? const LoadingView() : ErrorView(message: _error!, onRetry: _load);
    }
    if (stores.isEmpty) {
      return const EmptyState(
        icon: Icons.storefront_outlined,
        title: 'لسه مش بتتابع محلات',
        body: 'افتح أي محل واضغط «تابع المحل» عشان يوصلك جديده.',
      );
    }
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView.separated(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.all(16),
        itemCount: stores.length,
        separatorBuilder: (_, __) => const SizedBox(height: 10),
        itemBuilder: (context, i) {
          final s = stores[i];
          return Material(
            color: Colors.white,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: const BorderSide(color: kLine)),
            clipBehavior: Clip.antiAlias,
            child: ListTile(
              leading: const Icon(Icons.storefront_outlined, color: kNavy),
              title: Text(s.name, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
              trailing: TextButton(onPressed: () => _unfollow(s.slug), child: const Text('إلغاء المتابعة')),
              onTap: () async {
                await Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => StoreScreen(slug: s.slug, fallbackName: s.name)));
                if (mounted) await _load(); // may have been unfollowed there
              },
            ),
          );
        },
      ),
    );
  }
}
