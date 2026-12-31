import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../state/session.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/quick_messages.dart';

/// The shop's own wording for the ready WhatsApp messages and the review replies.
class OwnerMessagesScreen extends StatefulWidget {
  const OwnerMessagesScreen({super.key, this.kind = 'order'});

  final String kind;

  @override
  State<OwnerMessagesScreen> createState() => _OwnerMessagesScreenState();
}

class _OwnerMessagesScreenState extends State<OwnerMessagesScreen> {
  static const _kinds = {'order': 'للطلبات', 'customer': 'للعملاء', 'review': 'رد على التقييم'};
  static const _words = {
    'order': '{name} اسم العميل · {number} رقم الطلب · {total} المبلغ · {shop} اسم المحل · {link} رابط المحل',
    'customer': '{name} اسم العميل · {shop} اسم المحل · {link} رابط المحل',
  };
  late String _kind = widget.kind;
  late Future<Map<String, List<QuickMessage>>> _future = context.read<Repository>().quickMessages();
  bool _busy = false;

  Future<void> _put(List<QuickMessage>? list, String done) async {
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = true);
    try {
      final all = await context.read<Repository>().saveQuickMessages(_kind, list);
      if (mounted) setState(() { _future = Future.value(all); });
      messenger.showSnackBar(SnackBar(content: Text(done)));
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _edit(List<QuickMessage> list, int? index) async {
    final res = await showModalBottomSheet<QuickMessage>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => _MessageEditor(initial: index == null ? null : list[index], words: _words[_kind] ?? ''),
    );
    if (res == null || !mounted) return;
    final next = [...list];
    if (index == null) {
      next.add(res);
    } else {
      next[index] = res;
    }
    await _put(next, 'اتحفظت الرسالة');
  }

  @override
  Widget build(BuildContext context) {
    final store = context.watch<SessionState>().store;
    final sample = {'name': 'منى', 'number': 'T-1024', 'total': '850 ج.م', 'shop': store?.name.pick() ?? '', 'link': store == null ? '' : 'https://twistegy.com/s/${store.slug}'};
    return Scaffold(
      appBar: navyAppBar(title: 'الرسايل الجاهزة', subtitle: 'إنت اللي بتدوس إرسال'),
      body: FutureBuilder<Map<String, List<QuickMessage>>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: () => setState(() { _future = context.read<Repository>().quickMessages(); }));
          final list = snap.requireData[_kind] ?? const <QuickMessage>[];
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 14, 16, 40),
            children: [
              Wrap(spacing: 8, children: [for (final e in _kinds.entries) ChoiceChip(label: Text(e.value), selected: _kind == e.key, onSelected: (_) => setState(() => _kind = e.key))]),
              const SizedBox(height: 10),
              for (var i = 0; i < list.length; i++)
                Container(
                  margin: const EdgeInsets.only(bottom: 10),
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
                  child: Padding(
                    padding: const EdgeInsetsDirectional.fromSTEB(14, 6, 4, 14),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Row(children: [
                        Expanded(child: Text(list[i].title, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 15))),
                        IconButton(tooltip: 'تعديل', onPressed: _busy ? null : () => _edit(list, i), icon: const Icon(Icons.edit_outlined, size: 20, color: kNavy)),
                        IconButton(tooltip: 'مسح', onPressed: _busy ? null : () => _put([...list]..removeAt(i), 'اتمسحت الرسالة'), icon: const Icon(Icons.delete_outline_rounded, size: 20, color: kSale)),
                      ]),
                      Padding(padding: const EdgeInsetsDirectional.only(end: 10), child: Text(fillMessage(list[i].text, sample), style: const TextStyle(height: 1.6, color: kMuted))),
                    ]),
                  ),
                ),
              if (list.length < 12)
                OutlinedButton.icon(style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48)), onPressed: _busy ? null : () => _edit(list, null), icon: const Icon(Icons.add_rounded), label: const Text('رسالة جديدة')),
              TextButton.icon(onPressed: _busy ? null : () => _put(null, 'رجعت الرسايل الأصلية'), icon: const Icon(Icons.restart_alt_rounded, size: 18), label: const Text('رجّع الرسايل الأصلية')),
            ],
          );
        },
      ),
    );
  }
}

class _MessageEditor extends StatefulWidget {
  const _MessageEditor({required this.initial, required this.words});

  final QuickMessage? initial;
  final String words;

  @override
  State<_MessageEditor> createState() => _MessageEditorState();
}

class _MessageEditorState extends State<_MessageEditor> {
  late final _title = TextEditingController(text: widget.initial?.title ?? '');
  late final _text = TextEditingController(text: widget.initial?.text ?? '');

  @override
  void dispose() {
    _title.dispose();
    _text.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ok = _title.text.trim().isNotEmpty && _text.text.trim().length >= 2;
    return SafeArea(
      child: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.viewInsetsOf(context).bottom),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          TextField(controller: _title, maxLength: 40, onChanged: (_) => setState(() {}), decoration: const InputDecoration(labelText: 'عنوان قصير', counterText: '')),
          const SizedBox(height: 12),
          TextField(controller: _text, minLines: 3, maxLines: 7, maxLength: 600, onChanged: (_) => setState(() {}), decoration: const InputDecoration(labelText: 'نص الرسالة')),
          if (widget.words.isNotEmpty) Text('كلمات بتتبدّل لوحدها: ${widget.words}', style: const TextStyle(color: kMuted, fontSize: 12.5, height: 1.7)),
          const SizedBox(height: 14),
          FilledButton(onPressed: ok ? () => Navigator.pop(context, QuickMessage(_title.text.trim(), _text.text.trim())) : null, child: const Text('احفظ')),
        ]),
      ),
    );
  }
}
