import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../theme.dart';
import 'app_states.dart';

/// «المقاس طلع إيه؟»: one tap after delivery, no form. Pressing another answer changes it.
class FitAsk extends StatefulWidget {
  const FitAsk({super.key, required this.token, required this.productId, this.initial});

  final String token;
  final int productId;
  final String? initial;

  @override
  State<FitAsk> createState() => _FitAskState();
}

class _FitAskState extends State<FitAsk> {
  late String? _fit = widget.initial;

  Future<void> _send(String v) async {
    final before = _fit;
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _fit = v);
    try {
      await context.read<Repository>().sendFit(widget.token, widget.productId, v);
    } catch (e) {
      if (mounted) setState(() => _fit = before);
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(_fit == null ? 'المقاس طلع إيه؟' : 'شكرًا! ده بيساعد غيرك يختار مقاسه', style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy, fontSize: 12.5)),
        const SizedBox(height: 4),
        Wrap(spacing: 6, children: [
          for (final f in const [('small', 'ضيق'), ('true', 'مظبوط'), ('large', 'واسع')]) ChoiceChip(label: Text(f.$2), selected: _fit == f.$1, onSelected: (_) => _send(f.$1)),
        ]),
      ]),
    );
  }
}
