import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';

String _s(Object? v) => v == null ? '' : v.toString();
num _num(Object? v) => v is num ? v : (num.tryParse(_s(v)) ?? 0);
List<Map<String, dynamic>> _maps(Object? v) => v is List ? v.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : <Map<String, dynamic>>[];

/// Twila, the AI stylist: what customers complained about, the lessons that teach her, and the look of the day she proposes.
class AdminTwilaScreen extends StatelessWidget {
  const AdminTwilaScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 3,
      child: Scaffold(
        backgroundColor: kBg,
        appBar: AppBar(
          backgroundColor: kNavy,
          foregroundColor: Colors.white,
          surfaceTintColor: Colors.transparent,
          title: const Text('تويلا'),
          bottom: const TabBar(
            indicatorColor: kOrange,
            labelColor: Colors.white,
            unselectedLabelColor: Color(0xFFC2CAD6),
            tabs: [Tab(text: 'ملاحظات العملاء'), Tab(text: 'الدروس'), Tab(text: 'لوك اليوم')],
          ),
        ),
        body: const TabBarView(children: [_FeedbackTab(), _LessonsTab(), _LookTab()]),
      ),
    );
  }
}

void _say(BuildContext context, Object e) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e is String ? e : errorText(e))));

// ---------------------------------------------------------------- feedback

class _FeedbackTab extends StatefulWidget {
  const _FeedbackTab();

  @override
  State<_FeedbackTab> createState() => _FeedbackTabState();
}

class _FeedbackTabState extends State<_FeedbackTab> with AutomaticKeepAliveClientMixin {
  late Future<List<Map<String, dynamic>>> _future = context.read<AdminRepository>().stylistFeedback();

  @override
  bool get wantKeepAlive => true;

  Future<void> _refresh() async {
    final next = context.read<AdminRepository>().stylistFeedback();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  Future<void> _teach(Map<String, dynamic> f) async {
    final ctl = TextEditingController();
    final answer = await showDialog<String>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('علّم تويلا الرد الصح'),
        content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(_s(f['question']), style: const TextStyle(color: kMuted, fontSize: 13)),
          const SizedBox(height: 10),
          TextField(controller: ctl, minLines: 3, maxLines: 6, maxLength: 1000, decoration: const InputDecoration(hintText: 'اكتب الرد اللي تويلا لازم تقوله (10 حروف على الأقل)')),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d), child: const Text('إلغاء')),
          FilledButton(onPressed: () => Navigator.pop(d, ctl.text.trim()), child: const Text('احفظ كدرس')),
        ],
      ),
    );
    if (answer == null || !mounted) return;
    if (answer.length < 10) return _say(context, 'الرد لازم يكون 10 حروف على الأقل.');
    try {
      await context.read<AdminRepository>().teachStylistFromFeedback(_s(f['id']), answer);
      if (mounted) _say(context, 'اتحفظ كمسودة درس. اعتمده من تاب «الدروس».');
      _refresh();
    } catch (e) {
      if (mounted) _say(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return FutureBuilder<List<Map<String, dynamic>>>(
      future: _future,
      builder: (context, snap) {
        if (snap.connectionState != ConnectionState.done) return const LoadingView();
        if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
        final items = snap.requireData;
        return RefreshIndicator(
          onRefresh: _refresh,
          child: items.isEmpty
              ? ListView(children: const [SizedBox(height: 120), Center(child: Text('مفيش ملاحظات من العملاء دلوقتي.', style: TextStyle(color: kMuted)))])
              : ListView.separated(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.all(14),
                  itemCount: items.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 10),
                  itemBuilder: (context, i) {
                    final f = items[i];
                    return Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        if (_s(f['reason']).isNotEmpty) Text(_s(f['reason']), style: const TextStyle(color: kOrangeInk, fontWeight: FontWeight.w800, fontSize: 12.5)),
                        const SizedBox(height: 4),
                        Text(_s(f['question']).isEmpty ? '(من غير سؤال)' : _s(f['question']), style: const TextStyle(color: kNavy, fontWeight: FontWeight.w700)),
                        const SizedBox(height: 10),
                        Row(children: [
                          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: () => _teach(f), child: const Text('علّمها')),
                          const SizedBox(width: 8),
                          TextButton(
                            onPressed: () async {
                              try {
                                await context.read<AdminRepository>().deleteStylistFeedback(_s(f['id']));
                                _refresh();
                              } catch (e) {
                                if (context.mounted) _say(context, e);
                              }
                            },
                            child: const Text('تجاهل', style: TextStyle(color: kSale)),
                          ),
                        ]),
                      ]),
                    );
                  },
                ),
        );
      },
    );
  }
}

// ---------------------------------------------------------------- lessons + guidance

class _LessonsTab extends StatefulWidget {
  const _LessonsTab();

  @override
  State<_LessonsTab> createState() => _LessonsTabState();
}

class _LessonsTabState extends State<_LessonsTab> with AutomaticKeepAliveClientMixin {
  late Future<Map<String, dynamic>> _future = context.read<AdminRepository>().stylistTraining();
  final _guidance = TextEditingController();
  bool _loaded = false;
  bool _saving = false;

  @override
  bool get wantKeepAlive => true;

  @override
  void dispose() {
    _guidance.dispose();
    super.dispose();
  }

  Future<void> _refresh() async {
    final next = context.read<AdminRepository>().stylistTraining();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  Future<void> _saveGuidance() async {
    setState(() => _saving = true);
    try {
      await context.read<AdminRepository>().saveStylistGuidance(_guidance.text.trim());
      if (mounted) _say(context, 'اتحفظت التعليمات.');
    } catch (e) {
      if (mounted) _say(context, e);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _act(Future<void> Function() run) async {
    try {
      await run();
      _refresh();
    } catch (e) {
      if (mounted) _say(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    final repo = context.read<AdminRepository>();
    return FutureBuilder<Map<String, dynamic>>(
      future: _future,
      builder: (context, snap) {
        if (snap.connectionState != ConnectionState.done) return const LoadingView();
        if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
        final data = snap.requireData;
        if (!_loaded) {
          _guidance.text = _s(data['guidance']);
          _loaded = true;
        }
        final lessons = _maps(data['lessons']);
        final drafts = lessons.where((l) => _s(l['status']) == 'draft').toList();
        final approved = lessons.where((l) => _s(l['status']) != 'draft').toList();
        Widget lessonCard(Map<String, dynamic> l, {required bool draft}) => Container(
              margin: const EdgeInsets.only(bottom: 10),
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: draft ? kOrange : kLine)),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(_s(l['topic']).isEmpty ? 'درس' : _s(l['topic']), style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                const SizedBox(height: 4),
                Text('لو سألوا: ${_s(l['question'])}', style: const TextStyle(color: kMuted, fontSize: 12.5)),
                const SizedBox(height: 4),
                Text(_s(l['answer'])),
                const SizedBox(height: 8),
                Row(children: [
                  if (draft) FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: () => _act(() => repo.approveStylistLesson(_s(l['id']))), child: const Text('اعتمد')),
                  if (draft) const SizedBox(width: 8),
                  TextButton(onPressed: () => _act(() => repo.deleteStylistLesson(_s(l['id']))), child: const Text('مسح', style: TextStyle(color: kSale))),
                ]),
              ]),
            );
        return RefreshIndicator(
          onRefresh: _refresh,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.all(14),
            children: [
              const Text('تعليمات عامة لتويلا', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
              const SizedBox(height: 6),
              TextField(controller: _guidance, minLines: 3, maxLines: 8, maxLength: 5000, decoration: const InputDecoration(hintText: 'مثال: لا تقترحي أبداً ملابس ضيقة لو العميلة محجبة…')),
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: FilledButton(onPressed: _saving ? null : _saveGuidance, child: Text(_saving ? 'بيتحفظ…' : 'احفظ التعليمات')),
              ),
              const SizedBox(height: 18),
              Text('مسودات محتاجة اعتمادك (${drafts.length})', style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
              const SizedBox(height: 8),
              if (drafts.isEmpty) const Padding(padding: EdgeInsets.only(bottom: 10), child: Text('مفيش مسودات.', style: TextStyle(color: kMuted))),
              for (final l in drafts) lessonCard(l, draft: true),
              const SizedBox(height: 10),
              Text('دروس معتمدة (${approved.length})', style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
              const SizedBox(height: 8),
              if (approved.isEmpty) const Text('لسه مفيش دروس معتمدة.', style: TextStyle(color: kMuted)),
              for (final l in approved) lessonCard(l, draft: false),
            ],
          ),
        );
      },
    );
  }
}

// ---------------------------------------------------------------- look of the day

class _LookTab extends StatefulWidget {
  const _LookTab();

  @override
  State<_LookTab> createState() => _LookTabState();
}

class _LookTabState extends State<_LookTab> with AutomaticKeepAliveClientMixin {
  late Future<Map<String, dynamic>> _future = context.read<AdminRepository>().lookOfDay();
  bool _busy = false;

  @override
  bool get wantKeepAlive => true;

  Future<void> _refresh() async {
    final next = context.read<AdminRepository>().lookOfDay();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  Future<void> _run(Future<void> Function() action, {String? done}) async {
    setState(() => _busy = true);
    try {
      await action();
      if (done != null && mounted) _say(context, done);
      await _refresh();
    } catch (e) {
      if (mounted) _say(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    final repo = context.read<AdminRepository>();
    return FutureBuilder<Map<String, dynamic>>(
      future: _future,
      builder: (context, snap) {
        if (snap.connectionState != ConnectionState.done) return const LoadingView();
        if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
        final d = snap.requireData;
        final mode = _s(d['mode']);
        final proposal = d['proposal'] is Map ? Map<String, dynamic>.from(d['proposal'] as Map) : null;
        final entries = _maps(proposal?['entries']);
        final manualCount = d['manual'] is Map ? _maps((d['manual'] as Map)['outfits']).length : 0;
        return RefreshIndicator(
          onRefresh: _refresh,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.all(14),
            children: [
              const Text('مصدر لوك اليوم في الصفحة الرئيسية', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
              const SizedBox(height: 8),
              Wrap(spacing: 8, children: [
                for (final m in const [('ai', 'تويلا تقترح'), ('manual', 'يدوي'), ('off', 'مقفول')])
                  ChoiceChip(
                    label: Text(m.$2),
                    selected: mode == m.$1,
                    onSelected: _busy || mode == m.$1
                        ? null
                        : (_) {
                            if (m.$1 == 'manual' && manualCount == 0) {
                              _say(context, 'اللوك اليدوي بيتظبط من لوحة الويب. ضيف لوك كامل هناك الأول.');
                              return;
                            }
                            _run(() => repo.setLookOfDayMode(m.$1));
                          },
                  ),
              ]),
              if (mode == 'manual') Padding(padding: const EdgeInsets.only(top: 8), child: Text('$manualCount لوك يدوي متضاف (بيتعدّل من لوحة الويب).', style: const TextStyle(color: kMuted, fontSize: 12.5))),
              const SizedBox(height: 18),
              Row(children: [
                const Expanded(child: Text('اقتراح تويلا للمراجعة', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy))),
                OutlinedButton.icon(
                  onPressed: _busy ? null : () => _run(repo.generateLookProposal, done: 'اتولّد اقتراح جديد.'),
                  icon: const Icon(Icons.auto_awesome_outlined, size: 18),
                  label: Text(_busy ? 'ثواني…' : 'ولّد اقتراح'),
                ),
              ]),
              const SizedBox(height: 8),
              if (proposal == null || entries.isEmpty)
                const Padding(padding: EdgeInsets.symmetric(vertical: 20), child: Text('مفيش اقتراح معلّق. اضغط «ولّد اقتراح».', style: TextStyle(color: kMuted)))
              else ...[
                for (final e in entries) _ProposalEntry(entry: e),
                const SizedBox(height: 4),
                Row(children: [
                  Expanded(child: FilledButton(onPressed: _busy ? null : () => _run(repo.approveLookProposal, done: 'اتنشر لوك اليوم.'), child: const Text('اعتمد وانشر'))),
                  const SizedBox(width: 10),
                  OutlinedButton(onPressed: _busy ? null : () => _run(repo.discardLookProposal), child: const Text('ارفض')),
                ]),
              ],
              if (_s(d['approvedAt']).isNotEmpty) Padding(padding: const EdgeInsets.only(top: 14), child: Text('آخر اعتماد: ${_s(d['approvedAt'])}', style: const TextStyle(color: kMuted, fontSize: 12))),
            ],
          ),
        );
      },
    );
  }
}

class _ProposalEntry extends StatelessWidget {
  const _ProposalEntry({required this.entry});

  final Map<String, dynamic> entry;

  @override
  Widget build(BuildContext context) {
    final looks = _maps(entry['looks']);
    final who = _s(entry['audience']);
    final label = switch (who) { 'women' => 'ستات', 'men' => 'رجالة', 'kids' => 'أطفال', _ => who };
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(child: Text(label.isEmpty ? 'لوك' : label, style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy))),
          if (_num(entry['total']) > 0) Text(formatEgp(_num(entry['total'])), style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
        ]),
        for (final l in looks) ...[
          const Divider(height: 18),
          if (_s(l['title']).isNotEmpty || _s(l['occasion']).isNotEmpty) Text(_s(l['title']).isEmpty ? _s(l['occasion']) : _s(l['title']), style: const TextStyle(color: kOrangeInk, fontWeight: FontWeight.w700, fontSize: 12.5)),
          Builder(builder: (_) {
            final items = _maps(l['items']);
            final pick = _num(l['pick']).toInt();
            final chosen = items.isEmpty ? null : items[pick.clamp(0, items.length - 1)];
            if (chosen == null) return const SizedBox.shrink();
            final name = chosen['name'] is Map ? _s((chosen['name'] as Map)['ar']) : _s(chosen['name']);
            return Padding(
              padding: const EdgeInsets.only(top: 2),
              child: Row(children: [
                Expanded(child: Text(name, maxLines: 1, overflow: TextOverflow.ellipsis)),
                if (_num(chosen['price']) > 0) Text(formatEgp(_num(chosen['price'])), style: const TextStyle(color: kMuted, fontSize: 12.5)),
              ]),
            );
          }),
        ],
      ]),
    );
  }
}
