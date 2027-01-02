import 'dart:typed_data';

import 'package:flutter/material.dart';

import '../theme.dart';
import 'step_flow.dart';

/// The pieces of the short request forms («نوفرهالك», «جهاز العروسة»): one screen, a box to write in, a photo, and a number.

/// The white card that holds the form.
class QuickCard extends StatelessWidget {
  const QuickCard({super.key, required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(16),
    decoration: BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.circular(22),
      border: Border.all(color: kLine),
    ),
    child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children),
  );
}

/// One wide orange bar until there is a photo, then the photos with a place for one more.
class PhotoBar extends StatelessWidget {
  const PhotoBar({super.key, required this.label, required this.photos, required this.max, required this.onAdd, required this.onRemove});

  final String label;
  final List<Uint8List> photos;
  final int max;
  final VoidCallback onAdd;
  final ValueChanged<int> onRemove;

  @override
  Widget build(BuildContext context) {
    if (photos.isEmpty) {
      return Material(
        color: const Color(0xFFFFF4EC),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: const BorderSide(color: kOrange, width: 1.2),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onAdd,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 15, horizontal: 12),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                const Icon(Icons.photo_camera_outlined, color: kOrange, size: 25),
                const SizedBox(width: 10),
                Flexible(
                  child: Text(label, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: kOrangeInk)),
                ),
              ],
            ),
          ),
        ),
      );
    }
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        for (final (i, p) in photos.indexed)
          SizedBox(
            width: 84,
            height: 84,
            child: Stack(
              fit: StackFit.expand,
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(14),
                  child: Image.memory(p, fit: BoxFit.cover, cacheWidth: 300),
                ),
                PositionedDirectional(
                  top: 0,
                  end: 0,
                  child: IconButton(
                    tooltip: 'شيل الصورة',
                    onPressed: () => onRemove(i),
                    icon: const CircleAvatar(
                      radius: 12,
                      backgroundColor: Colors.black54,
                      child: Icon(Icons.close, size: 15, color: Colors.white),
                    ),
                  ),
                ),
              ],
            ),
          ),
        if (photos.length < max)
          InkWell(
            borderRadius: BorderRadius.circular(14),
            onTap: onAdd,
            child: Container(
              width: 84,
              height: 84,
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: kLine, width: 1.5),
              ),
              child: const Icon(Icons.add_photo_alternate_outlined, color: kOrange, semanticLabel: 'كمان صورة'),
            ),
          ),
      ],
    );
  }
}

/// An optional question: a small button that opens it, and shows its answer once there is one.
class Extra {
  const Extra(this.key, this.name, this.said, this.question);

  final String key;
  final String name;
  final String said;
  final Widget question;
}

/// Nobody is asked for anything: only who wants to add something taps its button. The same as the website's `Extras.jsx`.
class Extras extends StatelessWidget {
  const Extras({super.key, required this.title, required this.items, required this.open, required this.onOpen});

  final String title;
  final List<Extra> items;
  final String open;
  final ValueChanged<String> onOpen;

  String _short(String v) => v.length > 18 ? '${v.substring(0, 18)}…' : v;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(title, style: const TextStyle(color: kMuted, fontSize: 13)),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final e in items)
                StepChip(
                  e.said.isEmpty ? e.name : '${e.name}: ${_short(e.said)}',
                  icon: e.said.isNotEmpty ? null : (open == e.key ? Icons.remove : Icons.add),
                  on: e.said.isNotEmpty,
                  onTap: () => onOpen(open == e.key ? '' : e.key),
                ),
            ],
          ),
          for (final e in items)
            if (e.key == open)
              Container(
                key: ValueKey(e.key),
                margin: const EdgeInsets.only(top: 12),
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(16)),
                child: e.question,
              ),
        ],
      ),
    );
  }
}

/// The name and the number side by side, what is wrong if anything, and the one button.
class QuickSend extends StatelessWidget {
  const QuickSend({super.key, required this.name, required this.phone, required this.button, required this.note, required this.busy, required this.error, required this.onSend});

  final TextEditingController name;
  final TextEditingController phone;
  final String button;
  final String note;
  final bool busy;
  final String? error;
  final VoidCallback onSend;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: 18),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: name,
                textInputAction: TextInputAction.next,
                decoration: const InputDecoration(labelText: 'اسمك'),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: TextField(
                controller: phone,
                keyboardType: TextInputType.phone,
                textDirection: TextDirection.ltr,
                decoration: const InputDecoration(labelText: 'رقم الواتساب'),
              ),
            ),
          ],
        ),
        if (error != null)
          Padding(
            padding: const EdgeInsets.only(top: 10),
            child: Text(
              error!,
              textAlign: TextAlign.center,
              style: const TextStyle(color: kSale, fontWeight: FontWeight.w700),
            ),
          ),
        const SizedBox(height: 14),
        FilledButton(
          onPressed: busy ? null : onSend,
          child: busy ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white)) : Text(button),
        ),
        const SizedBox(height: 6),
        Text(
          note,
          textAlign: TextAlign.center,
          style: const TextStyle(color: kMuted, fontSize: 12.5),
        ),
      ],
    );
  }
}
