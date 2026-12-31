import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../models/owner_catalog.dart';
import '../../widgets/app_chrome.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/net_image.dart';
import '../../widgets/pick.dart';

/// Customer reviews of the shop's products: answer them publicly or hide a review.
class OwnerReviewsScreen extends StatefulWidget {
  const OwnerReviewsScreen({super.key, this.initial = 'all'});

  /// The filter it opens on: all, noreply, low, hidden.
  final String initial;

  @override
  State<OwnerReviewsScreen> createState() => _OwnerReviewsScreenState();
}

class _OwnerReviewsScreenState extends State<OwnerReviewsScreen> with PickMany {
  late Future<List<OwnerReview>> _future = context.read<Repository>().ownerReviews();
  late String _filter = widget.initial;

  late final Future<Map<String, List<QuickMessage>>> _quick = context.read<Repository>().quickMessages();

  Future<void> _reload() async {
    final next = context.read<Repository>().ownerReviews();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  Future<void> _reply(OwnerReview r) async {
    final c = TextEditingController(text: r.reply ?? '');
    var quick = const <QuickMessage>[];
    try {
      quick = (await _quick)['review'] ?? quick;
    } catch (_) {
      // The ready replies are a shortcut only.
    }
    if (!mounted) return;
    final text = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('رد على التقييم'),
        content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Wrap(spacing: 6, runSpacing: 6, children: [
            for (final m in quick) ActionChip(label: Text(m.title, style: const TextStyle(fontSize: 12)), onPressed: () => c.text = m.text),
          ]),
          const SizedBox(height: 10),
          TextField(controller: c, maxLines: 4, maxLength: 500, decoration: const InputDecoration(hintText: 'اكتب ردك، هيظهر تحت التقييم للعملاء')),
        ]),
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
          final all = snap.data ?? const <OwnerReview>[];
          if (all.isEmpty) {
            return const EmptyState(icon: Icons.star_outline_rounded, title: 'مفيش تقييمات لسه', body: 'تقييمات العملاء هتظهر هنا بعد ما يستلموا طلباتهم.');
          }
          final shown = all.where((r) => !r.hidden);
          final avg = shown.isEmpty ? 0.0 : shown.fold<int>(0, (a, r) => a + r.rating) / shown.length;
          final noReply = all.where((r) => r.reply == null && !r.hidden).length;
          final low = all.where((r) => r.rating <= 3 && !r.hidden).length;
          final hiddenN = all.where((r) => r.hidden).length;
          final items = all.where((r) => switch (_filter) {
                'noreply' => r.reply == null && !r.hidden,
                'low' => r.rating <= 3 && !r.hidden,
                'hidden' => r.hidden,
                _ => true,
              }).toList();
          Widget chip(String k, String label) => Padding(
                padding: const EdgeInsetsDirectional.only(end: 8),
                child: ChoiceChip(label: Text(label), selected: _filter == k, onSelected: (_) => setState(() => _filter = k)),
              );
          final repo = context.read<Repository>();
          return withPickBar<OwnerReview>(
            items: items,
            idOf: (r) => r.id,
            onDone: _reload,
            actions: [
              PickAction(label: 'رد واحد', icon: Icons.reply, main: true, only: (r) => r.reply == null, text: 'شكرًا لرأيك، نورتنا.', textHint: 'الرد هيظهر تحت كل تقييم محدد مالوش رد.', run: (r, text) => repo.updateOwnerReview(r.id, reply: text), done: 'اتنشر الرد'),
              PickAction(label: 'إخفاء', icon: Icons.visibility_off_outlined, only: (r) => !r.hidden, run: (r, _) => repo.updateOwnerReview(r.id, status: 'hidden'), done: 'اتخفوا'),
              PickAction(label: 'إظهار', icon: Icons.visibility_outlined, only: (r) => r.hidden, run: (r, _) => repo.updateOwnerReview(r.id, status: 'published'), done: 'ظهروا'),
            ],
            child: RefreshIndicator(
            onRefresh: _reload,
            child: ListView.separated(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.all(12),
              itemCount: items.length + 1,
              separatorBuilder: (_, __) => const SizedBox(height: 10),
              itemBuilder: (context, i) {
                if (i == 0) {
                  return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
                      child: Row(children: [
                        Text(avg.toStringAsFixed(1), style: const TextStyle(fontSize: 34, fontWeight: FontWeight.w900, color: kNavy)),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Row(children: [for (var s = 1; s <= 5; s++) Icon(s <= avg.round() ? Icons.star_rounded : Icons.star_outline_rounded, size: 20, color: const Color(0xFFF5A623))]),
                            Text('${shown.length} تقييم ظاهر${noReply > 0 ? ' · $noReply مستني ردك' : ''}', style: const TextStyle(color: kMuted, fontSize: 12.5)),
                          ]),
                        ),
                      ]),
                    ),
                    const SizedBox(height: 10),
                    SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      child: Row(children: [chip('all', 'الكل (${all.length})'), chip('noreply', 'من غير رد ($noReply)'), chip('low', '3 نجوم أو أقل ($low)'), if (hiddenN > 0) chip('hidden', 'مخفي ($hiddenN)')]),
                    ),
                    if (items.isEmpty) const Padding(padding: EdgeInsets.all(30), child: Center(child: Text('مفيش تقييمات في الفلتر ده', style: TextStyle(color: kMuted)))),
                  ]);
                }
                final r = items[i - 1];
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
                            pickBox(r.id),
                            const SizedBox(width: 4),
                            for (var s = 1; s <= 5; s++)
                              Icon(s <= r.rating ? Icons.star_rounded : Icons.star_outline_rounded, size: 18, color: const Color(0xFFF5A623)),
                            const SizedBox(width: 8),
                            Expanded(child: Text(r.name, style: const TextStyle(fontWeight: FontWeight.w700))),
                            Text(formatDateTime(r.createdAt), style: const TextStyle(color: kMuted, fontSize: 11.5)),
                          ],
                        ),
                        if (r.productName.isNotEmpty) Text(r.productName, style: const TextStyle(color: kMuted, fontSize: 12.5)),
                        if (r.comment.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text(r.comment, style: const TextStyle(height: 1.6))),
                        if (r.photos.isNotEmpty)
                          Padding(
                            padding: const EdgeInsets.only(top: 8),
                            child: Wrap(spacing: 8, runSpacing: 8, children: [
                              for (final p in r.photos)
                                GestureDetector(
                                  onTap: () => showDialog<void>(context: context, builder: (_) => Dialog(child: InteractiveViewer(child: NetImage(url: p.url(preferred: 'lg'), fit: BoxFit.contain)))),
                                  child: ClipRRect(borderRadius: BorderRadius.circular(12), child: SizedBox(width: 72, height: 72, child: NetImage(url: p.url(preferred: 'sm')))),
                                ),
                            ]),
                          ),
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
            ),
          );
        },
      ),
    );
  }
}
