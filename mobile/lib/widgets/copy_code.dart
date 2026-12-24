import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../theme.dart';

/// A code or link that copies itself when tapped.
class CopyCode extends StatelessWidget {
  const CopyCode(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) => OutlinedButton.icon(
        style: OutlinedButton.styleFrom(side: const BorderSide(color: kOrange)),
        onPressed: () {
          Clipboard.setData(ClipboardData(text: text));
          ScaffoldMessenger.of(context)
            ..hideCurrentSnackBar()
            ..showSnackBar(const SnackBar(content: Text('اتنسخ')));
        },
        icon: const Icon(Icons.copy_rounded, size: 17),
        label: Text(text, textDirection: TextDirection.ltr, overflow: TextOverflow.ellipsis),
      );
}
