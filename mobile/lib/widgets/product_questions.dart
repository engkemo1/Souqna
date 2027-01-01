import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../state/buyer.dart';
import '../theme.dart';
import '../util/friends.dart';
import 'app_states.dart';

/// «اسأل عن القطعة»: ask without leaving the page; the shop or Twist answers, and the answer stays for the next shopper.
class ProductQuestions extends StatefulWidget {
  const ProductQuestions({super.key, required this.storeSlug, required this.productSlug, required this.storeName});

  final String storeSlug;
  final String productSlug;
  final String storeName;

  @override
  State<ProductQuestions> createState() => _ProductQuestionsState();
}

class _ProductQuestionsState extends State<ProductQuestions> {
  List<Map<String, dynamic>> _items = const [];
  bool _all = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final repo = context.read<Repository>();
      final items = await repo.questions(widget.storeSlug, widget.productSlug, await FriendKeys.asker());
      if (mounted) setState(() => _items = items);
    } catch (_) {
      // an extra: the page works without it
    }
  }

  Future<void> _ask() async {
    final sent = await showModalBottomSheet<List<Map<String, dynamic>>>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (_) => _AskSheet(storeSlug: widget.storeSlug, productSlug: widget.productSlug),
    );
    if (sent == null || !mounted) return;
    setState(() => _items = sent);
    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('سؤالك وصل، والرد هيظهر هنا.')));
  }

  @override
  Widget build(BuildContext context) {
    final shown = _all ? _items : _items.take(3).toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('${widget.storeName.isEmpty ? 'المحل' : widget.storeName} أو فريق تويست هيرد عليك، والرد بيظهر لكل الناس.', style: const TextStyle(color: kMuted, fontSize: 13, height: 1.6)),
        for (final x in shown) ...[
          const Divider(height: 26, color: kLine),
          Text('${x['text'] ?? ''}', style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy, height: 1.6)),
          const SizedBox(height: 4),
          if (x['answer'] is String)
            Text.rich(
              TextSpan(children: [
                TextSpan(text: '${x['by'] == 'twist' ? 'تويست' : widget.storeName.isEmpty ? 'المحل' : widget.storeName}: ', style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
                TextSpan(text: '${x['answer']}'),
              ]),
              style: const TextStyle(color: kMuted, height: 1.7),
            )
          else
            const Text('سؤالك وصل، مستنيين الرد. باين لك إنت بس دلوقتي.', style: TextStyle(color: kOrangeInk, fontSize: 13, height: 1.6)),
        ],
        if (!_all && _items.length > 3)
          Align(alignment: AlignmentDirectional.centerStart, child: TextButton(onPressed: () => setState(() => _all = true), child: Text('شوف كل الأسئلة (${_items.length})'))),
        const SizedBox(height: 14),
        OutlinedButton.icon(onPressed: _ask, icon: const Icon(LucideIcons.messageCircle, size: 18), label: const Text('اكتب سؤالك')),
      ],
    );
  }
}

class _AskSheet extends StatefulWidget {
  const _AskSheet({required this.storeSlug, required this.productSlug});

  final String storeSlug;
  final String productSlug;

  @override
  State<_AskSheet> createState() => _AskSheetState();
}

class _AskSheetState extends State<_AskSheet> {
  final _text = TextEditingController();
  final _name = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    FriendKeys.name().then((v) {
      if (mounted && _name.text.isEmpty) _name.text = v;
    });
  }

  @override
  void dispose() {
    _text.dispose();
    _name.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    if (_text.text.trim().length < 4) {
      setState(() => _error = 'اكتب سؤالك الأول');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final repo = context.read<Repository>();
    final buyer = context.read<BuyerState>();
    try {
      final name = buyer.signedIn ? buyer.name : _name.text.trim();
      if (!buyer.signedIn) await FriendKeys.saveName(name);
      final items = await repo.askQuestion(widget.storeSlug, widget.productSlug, text: _text.text.trim(), name: name, key: await FriendKeys.asker());
      if (mounted) Navigator.of(context).pop(items);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = errorText(e);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final signedIn = context.select<BuyerState, bool>((b) => b.signedIn);
    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(20, 20, 20, 20 + MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text('اسأل عن القطعة', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: kNavy)),
          const SizedBox(height: 14),
          TextField(
            controller: _text,
            autofocus: true,
            minLines: 2,
            maxLines: 4,
            maxLength: 400,
            decoration: InputDecoration(labelText: 'سؤالك', hintText: 'مثلاً: القماش بيشف؟ المقاس واسع ولا مظبوط؟', counterText: '', errorText: _error, errorMaxLines: 3),
          ),
          if (!signedIn) ...[
            const SizedBox(height: 12),
            TextField(controller: _name, maxLength: 30, decoration: const InputDecoration(labelText: 'اسمك (اختياري)', counterText: '')),
          ],
          const SizedBox(height: 16),
          FilledButton(onPressed: _busy ? null : _send, child: Text(_busy ? 'ثانية واحدة…' : 'ابعت السؤال')),
        ],
      ),
    );
  }
}
