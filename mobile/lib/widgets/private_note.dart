import 'package:flutter/material.dart';

import '../theme.dart';
import 'app_states.dart';

/// A note only the shop sees (never the customer or the courier).
class PrivateNote extends StatefulWidget {
  const PrivateNote({super.key, required this.value, required this.onSave, this.hint = 'مثال: يتصل بعد العصر'});

  final String value;
  final Future<void> Function(String note) onSave;
  final String hint;

  @override
  State<PrivateNote> createState() => _PrivateNoteState();
}

class _PrivateNoteState extends State<PrivateNote> {
  late final TextEditingController _c = TextEditingController(text: widget.value);
  late String _saved = widget.value;
  bool _busy = false;

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final text = _c.text.trim();
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = true);
    try {
      await widget.onSave(text);
      if (mounted) setState(() => _saved = text);
      messenger.showSnackBar(const SnackBar(content: Text('اتحفظت الملاحظة')));
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final dirty = _c.text.trim() != _saved;
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      TextField(
        controller: _c,
        minLines: 1,
        maxLines: 4,
        maxLength: 500,
        onChanged: (_) => setState(() {}),
        decoration: InputDecoration(hintText: widget.hint, counterText: ''),
      ),
      const SizedBox(height: 6),
      Row(children: [
        const Icon(Icons.lock_outline_rounded, size: 14, color: kMuted),
        const SizedBox(width: 4),
        const Expanded(child: Text('بتظهر ليك وللموظفين بس', style: TextStyle(color: kMuted, fontSize: 12))),
        if (dirty)
          FilledButton(
            style: FilledButton.styleFrom(minimumSize: const Size(0, 40)),
            onPressed: _busy ? null : _save,
            child: const Text('احفظ'),
          ),
      ]),
    ]);
  }
}
