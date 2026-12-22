import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../models/admin_extra.dart';
import '../../widgets/app_chrome.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';

/// Reviews from every shop: hide an abusive one or bring it back.
class AdminReviewsScreen extends StatefulWidget {
  const AdminReviewsScreen({super.key});

  @override
  State<AdminReviewsScreen> createState() => _AdminReviewsScreenState();
}

class _AdminReviewsScreenState extends State<AdminReviewsScreen> {
  String _status = '';
  String _term = '';
  late Future<AdminReviewsPage> _future = _load();

  Future<AdminReviewsPage> _load() => context.read<AdminRepository>().reviews(status: _status);

  Future<void> _refresh() async {
    final next = _load();
    setState(() => _future = next);
    try {
      await next;
    } catch (_) {}
  }

  Future<void> _toggle(AdminReview r) async {
    try {
      await context.read<AdminRepository>().setReviewStatus(r.id, r.hidden ? 'published' : 'hidden');
      await _refresh();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: navyAppBar(title: 'التقييمات'),
      body: Column(
        children: [
          SizedBox(
            height: 52,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              children: [
                for (final f in const [('', 'الكل'), ('published', 'ظاهر'), ('hidden', 'مخفي')])
                  Padding(
                    padding: const EdgeInsets.only(left: 8),
                    child: ChoiceChip(
                      label: Text(f.$2),
                      selected: _status == f.$1,
                      onSelected: (_) {
                        setState(() => _status = f.$1);
                        _refresh();
                      },
                    ),
                  ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 0, 12, 4),
            child: TextField(
              decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'دوّر في التعليق أو المحل أو المنتج أو الاسم', isDense: true),
              onChanged: (v) => setState(() => _term = v.trim().toLowerCase()),
            ),
          ),
          Expanded(
            child: FutureBuilder<AdminReviewsPage>(
              future: _future,
              builder: (context, snap) {
                if (snap.connectionState != ConnectionState.done) return const LoadingView();
                if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
                final items = snap.requireData.items.where((r) => _term.isEmpty || '${r.name} ${r.store} ${r.product} ${r.comment}'.toLowerCase().contains(_term)).toList();
                if (items.isEmpty) return const EmptyState(icon: Icons.star_outline_rounded, title: 'مفيش تقييمات');
                return RefreshIndicator(
                  onRefresh: _refresh,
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
                                    Icon(s <= r.rating ? Icons.star_rounded : Icons.star_outline_rounded, size: 17, color: const Color(0xFFF5A623)),
                                  const SizedBox(width: 8),
                                  Expanded(child: Text(r.name, style: const TextStyle(fontWeight: FontWeight.w700))),
                                  Text(formatDateTime(r.createdAt), style: const TextStyle(color: kMuted, fontSize: 11.5)),
                                ],
                              ),
                              Text('${r.store} · ${r.product}', style: const TextStyle(color: kMuted, fontSize: 12.5)),
                              if (r.comment.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text(r.comment, style: const TextStyle(height: 1.6))),
                              if (r.reply != null)
                                Padding(padding: const EdgeInsets.only(top: 6), child: Text('رد المحل: ${r.reply}', style: const TextStyle(color: kMuted, fontSize: 12.5))),
                              Align(
                                alignment: AlignmentDirectional.centerStart,
                                child: TextButton.icon(
                                  onPressed: () => _toggle(r),
                                  icon: Icon(r.hidden ? Icons.visibility_outlined : Icons.visibility_off_outlined, size: 18),
                                  label: Text(r.hidden ? 'إظهار' : 'إخفاء'),
                                ),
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
          ),
        ],
      ),
    );
  }
}
