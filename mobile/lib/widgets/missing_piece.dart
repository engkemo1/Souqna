import 'package:flutter/material.dart';

import '../theme.dart';
import 'app_states.dart';

/// «القطعة خلصت» on one line of an open order (owner and admin apps). The shopper then chooses a replacement.
class MissingPiece extends StatefulWidget {
  const MissingPiece({super.key, required this.name, required this.missing, required this.canReport, required this.send, required this.onDone});

  final String name;
  final bool missing;
  final bool canReport;

  /// true = report it as sold out, false = «لقيتها».
  final Future<void> Function(bool missing) send;
  final VoidCallback onDone;

  @override
  State<MissingPiece> createState() => _MissingPieceState();
}

class _MissingPieceState extends State<MissingPiece> {
  bool _busy = false;

  Future<void> _go(bool missing) async {
    final messenger = ScaffoldMessenger.of(context);
    if (missing) {
      final ok = await showDialog<bool>(
        context: context,
        builder: (d) => AlertDialog(
          title: const Text('القطعة دي خلصت؟'),
          content: Text('«${widget.name}» هتتشال من البيع، وهنبعت للعميل بدايل من نفس المحل وبنفس مقاسه. الطلب مش هيتغيّر غير لما يختار.'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('رجوع')),
            FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('أيوه، خلصت')),
          ],
        ),
      );
      if (ok != true || !mounted) return;
    }
    setState(() => _busy = true);
    try {
      await widget.send(missing);
      messenger.showSnackBar(SnackBar(content: Text(missing ? 'اتبعت للعميل يختار بديل' : 'تمام، الطلب رجع زي ما كان')));
      if (mounted) widget.onDone();
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (widget.missing) {
      return Padding(
        padding: const EdgeInsets.only(top: 6),
        child: Wrap(spacing: 8, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
            decoration: BoxDecoration(color: const Color(0xFFFFF0E4), borderRadius: BorderRadius.circular(20)),
            child: const Text('خلصت · مستنيين العميل يختار', style: TextStyle(color: kOrangeInk, fontWeight: FontWeight.w800, fontSize: 11.5)),
          ),
          TextButton(onPressed: _busy ? null : () => _go(false), child: const Text('لقيتها')),
        ]),
      );
    }
    if (!widget.canReport) return const SizedBox.shrink();
    return TextButton.icon(
      onPressed: _busy ? null : () => _go(true),
      style: TextButton.styleFrom(foregroundColor: kOrangeInk, padding: EdgeInsets.zero),
      icon: const Icon(Icons.swap_horiz_rounded, size: 18),
      label: const Text('القطعة خلصت؟', style: TextStyle(fontSize: 12.5)),
    );
  }
}
