import 'package:flutter/material.dart';

import '../models/bilingual.dart';
import '../models/media.dart';
import '../theme.dart';
import 'app_chrome.dart';
import 'app_states.dart';
import 'net_image.dart';

const _quick = ['متوفر يا فندم، اطلبه دلوقتي.', 'المقاس مظبوط، خد مقاسك العادي.', 'الخامة مابتشفّش.', 'لو إنت في بنها، تقدر تقيسه قدام المندوب قبل ما تدفع.'];

/// «أسئلة العملاء»: one inbox for the shop and, with every shop in it, for the team.
class QuestionsInbox extends StatefulWidget {
  const QuestionsInbox({super.key, required this.load, required this.answer, this.hide});

  final Future<Map<String, dynamic>> Function(String status) load;
  final Future<void> Function(int id, String text) answer;

  /// Only the team hides a question (or brings it back).
  final Future<void> Function(int id, bool hidden)? hide;

  bool get team => hide != null;

  @override
  State<QuestionsInbox> createState() => _QuestionsInboxState();
}

class _QuestionsInboxState extends State<QuestionsInbox> {
  String _status = 'new';
  late Future<Map<String, dynamic>> _future = widget.load(_status);

  Future<void> _refresh() async {
    final next = widget.load(_status);
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {
      // the page shows it
    }
  }

  Future<void> _run(Future<void> Function() action, String done) async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      await action();
      messenger.showSnackBar(SnackBar(content: Text(done)));
      if (mounted) await _refresh();
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  Future<void> _reply(Map<String, dynamic> x) async {
    final text = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (_) => _ReplySheet(question: '${x['text'] ?? ''}', answer: '${x['answer'] ?? ''}'),
    );
    if (text == null || !mounted) return;
    await _run(() => widget.answer((x['id'] as num).toInt(), text), 'الرد اتنشر تحت المنتج');
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: kBg,
        appBar: navyAppBar(title: 'أسئلة العملاء', subtitle: widget.team ? 'المحل بيوصله برضه، وأول رد بيظهر' : 'اللي بيسأل قرّب يشتري، رد بسرعة'),
        body: FutureBuilder<Map<String, dynamic>>(
          future: _future,
          builder: (context, snap) {
            final data = snap.data;
            final counts = data?['counts'];
            final waiting = counts is Map && counts['new'] is num ? (counts['new'] as num).toInt() : 0;
            return Column(
              children: [
                SizedBox(
                  height: 54,
                  child: ListView(
                    scrollDirection: Axis.horizontal,
                    padding: const EdgeInsets.fromLTRB(8, 8, 8, 0),
                    children: [
                      for (final (key, label) in [('new', waiting > 0 ? 'مستني رد ($waiting)' : 'مستني رد'), ('answered', 'اترد عليه'), ('', 'الكل'), if (widget.team) ('hidden', 'مخفي')])
                        Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 4),
                          child: ChoiceChip(
                            label: Text(label),
                            selected: _status == key,
                            onSelected: (_) {
                              _status = key;
                              _refresh();
                            },
                          ),
                        ),
                    ],
                  ),
                ),
                Expanded(
                  child: snap.connectionState != ConnectionState.done
                      ? const LoadingView()
                      : snap.hasError || data == null
                          ? ErrorView(message: errorText(snap.error), onRetry: _refresh)
                          : _list((data['items'] is List ? data['items'] as List : const []).whereType<Map<String, dynamic>>().toList()),
                ),
              ],
            );
          },
        ),
      );

  Widget _list(List<Map<String, dynamic>> items) => RefreshIndicator(
        onRefresh: _refresh,
        child: items.isEmpty
            ? scrollableState(context, const EmptyView(message: 'مفيش أسئلة هنا. لما عميل يسأل تحت منتج هيوصلك إشعار.'))
            : ListView.separated(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.fromLTRB(12, 10, 12, 28),
                itemCount: items.length,
                separatorBuilder: (_, __) => const SizedBox(height: 10),
                itemBuilder: (_, i) => _tile(items[i]),
              ),
      );

  Widget _tile(Map<String, dynamic> x) {
    final product = x['product'] is Map<String, dynamic> ? x['product'] as Map<String, dynamic> : const <String, dynamic>{};
    final store = x['store'] is Map<String, dynamic> ? x['store'] as Map<String, dynamic> : const <String, dynamic>{};
    final image = MediaImage.fromJson(product['image']);
    final answer = '${x['answer'] ?? ''}';
    final hidden = x['status'] == 'hidden';
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              ClipRRect(borderRadius: BorderRadius.circular(12), child: SizedBox(width: 56, height: 72, child: NetImage(url: image?.url(preferred: 'thumb')))),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text([Bilingual.fromJson(product['name']).pick(), if (widget.team) Bilingual.fromJson(store['name']).pick()].join(' · '), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 12.5)),
                    Text('${x['text'] ?? ''}', style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy, height: 1.6)),
                    Text('${x['name'] ?? 'عميل'} · ${'${x['at'] ?? ''}'.split(' ').first}${hidden ? ' · مخفي' : ''}', style: const TextStyle(color: kMuted, fontSize: 12)),
                  ],
                ),
              ),
            ],
          ),
          if (answer.isNotEmpty)
            Container(
              margin: const EdgeInsets.only(top: 10),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(12)),
              child: Text('${x['by'] == 'twist' ? 'رد تويست' : 'رد المحل'}: $answer', style: const TextStyle(height: 1.6)),
            ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: answer.isEmpty ? FilledButton(onPressed: () => _reply(x), child: const Text('رد')) : OutlinedButton(onPressed: () => _reply(x), child: const Text('عدّل الرد')),
              ),
              if (widget.team) ...[
                const SizedBox(width: 8),
                TextButton(onPressed: () => _run(() => widget.hide!((x['id'] as num).toInt(), !hidden), hidden ? 'السؤال رجع' : 'السؤال اتخفى'), child: Text(hidden ? 'رجّعه' : 'اخفيه')),
              ],
            ],
          ),
        ],
      ),
    );
  }
}

class _ReplySheet extends StatefulWidget {
  const _ReplySheet({required this.question, required this.answer});

  final String question;
  final String answer;

  @override
  State<_ReplySheet> createState() => _ReplySheetState();
}

class _ReplySheetState extends State<_ReplySheet> {
  late final _text = TextEditingController(text: widget.answer);

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(20, 20, 20, 20 + MediaQuery.viewInsetsOf(context).bottom),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(widget.question, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: kNavy, height: 1.6)),
            const SizedBox(height: 12),
            if (widget.answer.isEmpty) Wrap(spacing: 6, runSpacing: 2, children: [for (final q in _quick) ActionChip(label: Text(q, style: const TextStyle(fontSize: 12.5)), onPressed: () => _text.text = q)]),
            const SizedBox(height: 10),
            TextField(controller: _text, autofocus: true, minLines: 2, maxLines: 5, maxLength: 600, decoration: const InputDecoration(labelText: 'ردك، بيظهر لكل اللي يفتح المنتج', counterText: '')),
            const SizedBox(height: 14),
            ValueListenableBuilder(
              valueListenable: _text,
              builder: (_, v, __) => FilledButton(onPressed: v.text.trim().length < 2 ? null : () => Navigator.of(context).pop(v.text.trim()), child: const Text('انشر الرد')),
            ),
          ],
        ),
      );
}
