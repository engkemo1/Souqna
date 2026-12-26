import 'package:flutter/material.dart';

import '../theme.dart';

/// − 3 + with full-size touch targets.
class QtyStepper extends StatelessWidget {
  const QtyStepper({super.key, required this.value, required this.onChanged, this.min = 1});

  final int value;
  final int min;
  final ValueChanged<int>? onChanged;

  @override
  Widget build(BuildContext context) {
    final change = onChanged;
    Widget button(IconData icon, String tip, bool on, int next) => IconButton(
          visualDensity: VisualDensity.compact,
          tooltip: tip,
          onPressed: change != null && on ? () => change(next) : null,
          icon: Icon(icon, size: 18),
        );
    return Container(
      decoration: BoxDecoration(border: Border.all(color: kLine, width: 1.4), borderRadius: BorderRadius.circular(24)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          button(Icons.remove, 'قلّل', value > min, value - 1),
          SizedBox(width: 22, child: Text('$value', textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy))),
          button(Icons.add, 'زوّد', value < 500, value + 1),
        ],
      ),
    );
  }
}
