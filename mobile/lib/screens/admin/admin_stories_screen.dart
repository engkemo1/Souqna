import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../models/media.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/net_image.dart';

/// Every story that is live now, from all shops. Remove one that should not be there.
class AdminStoriesScreen extends StatefulWidget {
  const AdminStoriesScreen({super.key});

  @override
  State<AdminStoriesScreen> createState() => _AdminStoriesScreenState();
}

class _AdminStoriesScreenState extends State<AdminStoriesScreen> {
  late Future<List<Map<String, dynamic>>> _future = context.read<AdminRepository>().allStories();

  Future<void> _refresh() async {
    final next = context.read<AdminRepository>().allStories();
    setState(() => _future = next);
    try {
      await next;
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'ستوري المحلات'),
      body: FutureBuilder<List<Map<String, dynamic>>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
          final items = snap.requireData;
          if (items.isEmpty) return const EmptyState(icon: Icons.auto_awesome_outlined, title: 'مفيش ستوري دلوقتي', body: 'أي ستوري ينشرها محل هتظهر هنا لمدة 24 ساعة.');
          return RefreshIndicator(
            onRefresh: _refresh,
            child: ListView.separated(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(14, 14, 14, 100),
              itemCount: items.length,
              separatorBuilder: (_, __) => const SizedBox(height: 10),
              itemBuilder: (context, i) {
                final s = items[i];
                final url = MediaImage.fromJson(s['image'] ?? s['media'])?.url(preferred: 'sm');
                final store = s['store'] is Map ? '${(s['store'] as Map)['name'] ?? ''}' : '';
                return Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
                  child: Row(children: [
                    ClipRRect(borderRadius: BorderRadius.circular(12), child: SizedBox(width: 56, height: 72, child: url == null ? Container(color: kSurface, child: const Icon(LucideIcons.type, color: kMuted)) : NetImage(url: url))),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(store, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                        Text(((s['caption'] ?? '').toString().isEmpty ? 'من غير نص' : s['caption']).toString(), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 12.5)),
                      ]),
                    ),
                    IconButton(
                      icon: const Icon(LucideIcons.trash2, size: 19, color: kSale),
                      onPressed: () async {
                        final ok = await showDialog<bool>(
                          context: context,
                          builder: (d) => AlertDialog(
                            title: const Text('مسح الستوري؟'),
                            actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')), TextButton(onPressed: () => Navigator.pop(d, true), child: const Text('امسح'))],
                          ),
                        );
                        if (ok != true || !context.mounted) return;
                        try {
                          await context.read<AdminRepository>().deleteStory((s['id'] as num).toInt());
                          _refresh();
                        } catch (e) {
                          if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
                        }
                      },
                    ),
                  ]),
                );
              },
            ),
          );
        },
      ),
    );
  }
}
