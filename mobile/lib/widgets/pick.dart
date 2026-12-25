import 'package:flutter/material.dart';

import '../theme.dart';
import 'app_states.dart';

/// One thing that can be done to every selected row. Each row goes through the same request its own button uses.
class PickAction<T> {
  const PickAction({
    required this.label,
    required this.icon,
    required this.run,
    this.done = 'تم',
    this.only,
    this.group,
    this.danger = false,
    this.main = false,
    this.confirm,
    this.options,
    this.optionsTitle = 'اختار',
    this.text,
    this.textHint,
  });

  final String label;
  final IconData icon;

  /// [value] is the option that was picked, or the text that was written; null for a plain action.
  final Future<void> Function(T item, String? value) run;
  final String done;

  /// Rows it does not apply to are skipped (switching on what is already on, for example).
  final bool Function(T item)? only;

  /// Rows with the same key move together on the server, so they need one request.
  final Object Function(T item)? group;
  final bool danger;
  final bool main;

  /// A question asked first. A [danger] action always asks.
  final String Function(List<T> items)? confirm;

  /// A choice made once for all the rows: value and label.
  final Future<List<MapEntry<String, String>>> Function()? options;
  final String optionsTitle;

  /// A text written once for all the rows (this is its starting value).
  final String? text;
  final String? textHint;
}

/// Selecting many rows of a list: a box on every row, and a bar at the bottom while something is selected.
mixin PickMany<W extends StatefulWidget> on State<W> {
  final Set<int> picked = {};
  String? _progress;

  bool get picking => picked.isNotEmpty;

  void togglePick(int id) {
    if (_progress != null) return;
    setState(() => picked.contains(id) ? picked.remove(id) : picked.add(id));
  }

  Widget pickBox(int id) => SizedBox(
        width: 38,
        height: 38,
        child: Checkbox(value: picked.contains(id), onChanged: (_) => togglePick(id)),
      );

  /// The list with the selection bar under it.
  Widget withPickBar<T>({required Widget child, required List<T> items, required int Function(T) idOf, required List<PickAction<T>> actions, required Future<void> Function() onDone}) {
    final chosen = items.where((x) => picked.contains(idOf(x))).toList();
    return Column(children: [
      Expanded(child: child),
      if (chosen.isNotEmpty || _progress != null) _bar<T>(items, chosen, idOf, actions, onDone),
    ]);
  }

  Widget _bar<T>(List<T> items, List<T> chosen, int Function(T) idOf, List<PickAction<T>> actions, Future<void> Function() onDone) {
    final busy = _progress != null;
    final all = chosen.length == items.length;
    return Material(
      color: Colors.white,
      elevation: 12,
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(8, 6, 8, 8),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Row(children: [
              IconButton(tooltip: 'إلغاء التحديد', onPressed: busy ? null : () => setState(picked.clear), icon: const Icon(Icons.close)),
              Expanded(child: Text(_progress ?? '${chosen.length} محدد', style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy))),
              if (!all) TextButton(onPressed: busy ? null : () => setState(() => picked.addAll(items.map(idOf))), child: Text('حدد الكل (${items.length})')),
            ]),
            SizedBox(
              height: 46,
              child: ListView(scrollDirection: Axis.horizontal, children: [
                for (final a in actions)
                  Padding(padding: const EdgeInsets.symmetric(horizontal: 4), child: _button<T>(a, a.only == null ? chosen : chosen.where(a.only!).toList(), chosen.length, idOf, busy, onDone)),
              ]),
            ),
          ]),
        ),
      ),
    );
  }

  Widget _button<T>(PickAction<T> a, List<T> rows, int total, int Function(T) idOf, bool busy, Future<void> Function() onDone) {
    final tap = busy || rows.isEmpty ? null : () => _start<T>(a, rows, total, idOf, onDone);
    final icon = Icon(a.icon, size: 18);
    final label = Text(a.label, style: const TextStyle(fontWeight: FontWeight.w800));
    if (a.main) return FilledButton.icon(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: tap, icon: icon, label: label);
    return OutlinedButton.icon(style: OutlinedButton.styleFrom(minimumSize: const Size(0, 44), foregroundColor: a.danger ? kSale : kNavy), onPressed: tap, icon: icon, label: label);
  }

  Future<void> _start<T>(PickAction<T> a, List<T> rows, int total, int Function(T) idOf, Future<void> Function() onDone) async {
    String? value;
    final skipped = total - rows.length;
    final note = skipped > 0 ? '$skipped من المحدد مش هيتأثر.' : '';
    if (a.options != null) {
      value = await showModalBottomSheet<String>(
        context: context,
        isScrollControlled: true,
        showDragHandle: true,
        backgroundColor: Colors.white,
        builder: (_) => _OptionsSheet(title: a.optionsTitle, subtitle: 'هيتطبق على ${rows.length}. $note', load: a.options!),
      );
      if (value == null) return;
    } else if (a.text != null) {
      value = await showDialog<String>(context: context, builder: (_) => _TextDialog(title: '${a.label} (${rows.length})', initial: a.text!, hint: [a.textHint ?? '', note].where((x) => x.isNotEmpty).join(' '), button: a.label));
      if (value == null) return;
    } else if (a.danger || a.confirm != null) {
      final ask = a.confirm?.call(rows) ?? 'مش هينفع ترجّعهم بعد كده.';
      final ok = await showDialog<bool>(
        context: context,
        builder: (d) => AlertDialog(
          title: Text('${a.label} (${rows.length})'),
          content: Text([ask, note].where((x) => x.isNotEmpty).join(' ')),
          actions: [
            TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('إلغاء')),
            FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 44), backgroundColor: a.danger ? kSale : kNavy), onPressed: () => Navigator.pop(d, true), child: Text(a.label)),
          ],
        ),
      );
      if (ok != true) return;
    }
    if (!mounted) return;
    await _runAll<T>(a, rows, value, idOf, onDone);
  }

  Future<void> _runAll<T>(PickAction<T> a, List<T> rows, String? value, int Function(T) idOf, Future<void> Function() onDone) async {
    final messenger = ScaffoldMessenger.of(context);
    final sets = <Object, List<T>>{};
    for (final x in rows) {
      sets.putIfAbsent(a.group?.call(x) ?? idOf(x), () => []).add(x);
    }
    final failed = <int>{};
    var why = '';
    var i = 0;
    for (final set in sets.values) {
      i++;
      if (mounted) setState(() => _progress = '$i من ${sets.length}…');
      try {
        await a.run(set.first, value);
      } catch (e) {
        failed.addAll(set.map(idOf));
        if (why.isEmpty) why = errorText(e);
      }
    }
    final ok = rows.length - failed.length;
    messenger.showSnackBar(SnackBar(content: Text(failed.isEmpty ? '${a.done} ($ok)' : '${ok > 0 ? 'تم $ok، و' : ''}${failed.length} لأ: $why')));
    if (!mounted) return;
    // what failed stays selected, so it can be tried again
    setState(() {
      _progress = null;
      picked
        ..clear()
        ..addAll(failed);
    });
    await onDone();
  }
}

class _OptionsSheet extends StatefulWidget {
  const _OptionsSheet({required this.title, required this.subtitle, required this.load});

  final String title;
  final String subtitle;
  final Future<List<MapEntry<String, String>>> Function() load;

  @override
  State<_OptionsSheet> createState() => _OptionsSheetState();
}

class _OptionsSheetState extends State<_OptionsSheet> {
  late final Future<List<MapEntry<String, String>>> _future = widget.load();

  @override
  Widget build(BuildContext context) => SafeArea(
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: MediaQuery.of(context).size.height * 0.7),
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Text(widget.title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: kNavy)),
              const SizedBox(height: 4),
              Text(widget.subtitle, style: const TextStyle(color: kMuted, fontSize: 13)),
              const SizedBox(height: 10),
              FutureBuilder<List<MapEntry<String, String>>>(
                future: _future,
                builder: (context, snap) {
                  if (snap.connectionState != ConnectionState.done) return const Padding(padding: EdgeInsets.all(20), child: Center(child: CircularProgressIndicator(strokeWidth: 2.5)));
                  if (snap.hasError) return Text(errorText(snap.error), style: const TextStyle(color: kSale));
                  final list = snap.requireData;
                  if (list.isEmpty) return const Padding(padding: EdgeInsets.all(20), child: Text('مفيش اختيارات متاحة.', textAlign: TextAlign.center, style: TextStyle(color: kMuted)));
                  return Column(children: [
                    for (final e in list)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: OutlinedButton(
                          style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48), foregroundColor: kNavy, alignment: AlignmentDirectional.centerStart),
                          onPressed: () => Navigator.pop(context, e.key),
                          child: Text(e.value, style: const TextStyle(fontWeight: FontWeight.w700)),
                        ),
                      ),
                  ]);
                },
              ),
            ]),
          ),
        ),
      );
}

class _TextDialog extends StatefulWidget {
  const _TextDialog({required this.title, required this.initial, required this.hint, required this.button});

  final String title;
  final String initial;
  final String hint;
  final String button;

  @override
  State<_TextDialog> createState() => _TextDialogState();
}

class _TextDialogState extends State<_TextDialog> {
  late final _c = TextEditingController(text: widget.initial);

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
        title: Text(widget.title),
        content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          TextField(controller: _c, minLines: 2, maxLines: 4, maxLength: 300, onChanged: (_) => setState(() {})),
          if (widget.hint.isNotEmpty) Text(widget.hint, style: const TextStyle(color: kMuted, fontSize: 12.5)),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: const Text('إلغاء')),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: _c.text.trim().length < 3 ? null : () => Navigator.pop(context, _c.text.trim()), child: Text(widget.button)),
        ],
      );
}
