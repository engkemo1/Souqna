import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../screens/owner/owner_messages_screen.dart';
import '../state/session.dart';
import '../theme.dart';
import '../util/app_links.dart';
import 'order_item_photo.dart';

/// Fills «أهلاً {name}» with the real words; a word with no value is dropped.
String fillMessage(String text, Map<String, String> vars) =>
    text.replaceAllMapped(RegExp(r'\{(name|number|total|shop|link)\}'), (m) => vars[m[1]] ?? '').replaceAll(RegExp(r' {2,}'), ' ').trim();

/// The shop's ready WhatsApp messages: one tap opens the chat with the text written, and the owner presses send.
class QuickMessages extends StatefulWidget {
  const QuickMessages({super.key, required this.kind, required this.name, required this.phone, this.number = '', this.total = ''});

  /// order | customer
  final String kind;
  final String name;
  final String phone;
  final String number;
  final String total;

  @override
  State<QuickMessages> createState() => _QuickMessagesState();
}

class _QuickMessagesState extends State<QuickMessages> {
  late Future<Map<String, List<QuickMessage>>> _future = context.read<Repository>().quickMessages();

  Future<void> _edit() async {
    await Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => OwnerMessagesScreen(kind: widget.kind)));
    if (mounted) setState(() { _future = context.read<Repository>().quickMessages(); });
  }

  @override
  Widget build(BuildContext context) {
    final session = context.watch<SessionState>();
    final store = session.store;
    final vars = {
      'name': widget.name.trim().split(RegExp(r'\s+')).first,
      'number': widget.number,
      'total': widget.total,
      'shop': store?.name.pick() ?? '',
      'link': store == null ? '' : 'https://twistegy.com/s/${store.slug}',
    };
    return FutureBuilder<Map<String, List<QuickMessage>>>(
      future: _future,
      builder: (context, snap) {
        final list = snap.data?[widget.kind] ?? const <QuickMessage>[];
        if (list.isEmpty) return const SizedBox.shrink();
        return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            const Expanded(child: Text('رسالة جاهزة على واتساب', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy))),
            if (session.staffPerm != 'orders') TextButton(onPressed: _edit, child: const Text('عدّل الرسايل')),
          ]),
          Wrap(spacing: 8, runSpacing: 4, children: [
            for (final m in list)
              ActionChip(
                avatar: const Icon(Icons.chat_rounded, size: 16, color: Color(0xFF1FA855)),
                label: Text(m.title),
                onPressed: () => openAppLink(context, '${whatsappLink(widget.phone)}?text=${Uri.encodeComponent(fillMessage(m.text, vars))}', external: true),
              ),
          ]),
        ]);
      },
    );
  }
}
