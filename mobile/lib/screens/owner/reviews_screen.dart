import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../models/owner_catalog.dart';
import '../../widgets/app_chrome.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';

/// Customer reviews of the shop's products: answer them publicly or hide a review.
class OwnerReviewsScreen extends StatefulWidget {
  const OwnerReviewsScreen({super.key});

  @override
  State<OwnerReviewsScreen> createState() => _OwnerReviewsScreenState();
}

class _OwnerReviewsScreenState extends State<OwnerReviewsScreen> {
  late Future<List<OwnerReview>> _future = context.read<Repository>().ownerReviews();

  Future<void> _reload() async {
    final next = context.read<Repository>().ownerReviews();
    setState(() => _future = next);
    try {
      await next;
    } catch (_) {}
  }

  Future<void> _reply(OwnerReview r) async {
    final c = TextEditingController(text: r.reply ?? '');
    final text = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('رد على التقييم'),
        content: TextField(controller: c, maxLines: 4, maxLength: 500, decoration: const InputDecoration(hintText: 'اكتب ردك، هيظهر تحت التقييم للعملاء')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('إلغاء')),
          FilledButton(onPressed: () => Navigator.pop(ctx, c.text.trim()), child: const Text('نشر الرد')),
        ],
      ),
    );
    c.dispose();
    if (text == null) return;
    await _run(() => context.read<Repository>().updateOwnerReview(r.id, reply: text));
  }

  Future<void> _toggle(OwnerReview r) =>
      _run(() => context.read<Repository>().updateOwnerReview(r.id, status: r.hidden ? 'published' : 'hidden'));

  Future<void> _run(Future<void> Function() action) async {
    try {
      await action();
      await _reload();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: navyAppBar(title: 'التقييمات'),
      body: FutureBuilder<List<OwnerReview>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _reload);
          final items = snap.data ?? const <OwnerReview>[];
          if (items.isEmpty) {
            return const EmptyState(icon: Icons.star_outline_rounded, title: 'مفيش تقييمات لسه', body: 'تقييمات العملاء هتظهر هنا بعد ما يستلموا طلباتهم.');
          }
          return RefreshIndicator(
            onRefresh: _reload,
            child: ListView.separated(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.all(12),
              itemCount: items.length,
              separatorBuilder: (_, __) => const SizedBox(height: 10),
              itemBuilder: (context, i) {
                final r = items[i];
                return Opacity(
                  opacity: r.hidden ? 0.55 : 1,
                  child: Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            for (var s = 1; s <= 5; s++)
                              Icon(s <= r.rating ? Icons.star_rounded : Icons.star_outline_rounded, size: 18, color: const Color(0xFFF5A623)),
                            const SizedBox(width: 8),
                            Expanded(child: Text(r.name, style: const TextStyle(fontWeight: FontWeight.w700))),
                            Text(formatDateTime(r.createdAt), style: const TextStyle(color: kMuted, fontSize: 11.5)),
                          ],
                        ),
                        if (r.productName.isNotEmpty) Text(r.productName, style: const TextStyle(color: kMuted, fontSize: 12.5)),
                        if (r.comment.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text(r.comment, style: const TextStyle(height: 1.6))),
                        if (r.reply != null)
                          Container(
                            width: double.infinity,
                            margin: const EdgeInsets.only(top: 8),
                            padding: const EdgeInsets.all(10),
                            decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(10)),
                            child: Text('ردك: ${r.reply}', style: const TextStyle(color: kMuted, fontSize: 13, height: 1.5)),
                          ),
                        Row(
                          children: [
                            TextButton.icon(onPressed: () => _reply(r), icon: const Icon(Icons.reply, size: 18), label: Text(r.reply == null ? 'رد' : 'عدّل الرد')),
                            TextButton.icon(
                              onPressed: () => _toggle(r),
                              icon: Icon(r.hidden ? Icons.visibility_outlined : Icons.visibility_off_outlined, size: 18),
                              label: Text(r.hidden ? 'إظهار' : 'إخفاء'),
                            ),
                          ],
                        ),
                      ],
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
