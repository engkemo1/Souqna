import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/tracking.dart';
import '../theme.dart';
import '../util/format.dart';
import 'app_states.dart';
import 'net_image.dart';
import 'order_item_photo.dart';

/// «قطعة من طلبك خلصت»: pick a replacement from the same shop in the same size, or carry on without it.
/// Nothing changes before the final button.
class SwapCard extends StatefulWidget {
  const SwapCard({super.key, required this.swap, required this.token, required this.basketCount, required this.onDone});

  final TrackSwap swap;
  final String token;

  /// How many shops share this basket (the total shown here is this shop's order only).
  final int basketCount;

  /// The order as it is now; null when the choice failed and the page should simply reload.
  final void Function(TrackedOrder? order) onDone;

  @override
  State<SwapCard> createState() => _SwapCardState();
}

class _SwapCardState extends State<SwapCard> {
  int? _pick; // index of an option, or -1 for «carry on without it»
  bool _busy = false;

  Future<void> _send() async {
    final s = widget.swap;
    final pick = _pick;
    if (pick == null) return;
    final option = pick >= 0 ? s.options[pick] : null;
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = true);
    try {
      final order = await context.read<Repository>().answerSwap(widget.token, s.id, option: option);
      messenger.showSnackBar(SnackBar(content: Text(option != null ? 'تمام، بدّلنا القطعة في طلبك' : (s.only ? 'الطلب اتلغى' : 'تمام، هنكمّل بالباقي'))));
      if (mounted) widget.onDone(order);
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
      if (mounted) widget.onDone(null);
    } finally {
      if (mounted) {
        setState(() {
          _busy = false;
          _pick = null;
        });
      }
    }
  }

  String _diff(num d) => d == 0 ? 'نفس السعر' : (d > 0 ? '+${formatEgp(d)}' : 'أوفر ${formatEgp(-d)}');

  Widget _option(int i) {
    final x = widget.swap.options[i];
    final on = _pick == i;
    return Semantics(
      button: true,
      selected: on,
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: _busy ? null : () => setState(() => _pick = i),
        child: Container(
          width: 134,
          clipBehavior: Clip.antiAlias,
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: on ? kOrange : kLine, width: 2)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Stack(children: [
              SizedBox(width: 134, height: 158, child: NetImage(url: x.image?.url(preferred: 'sm'))),
              if (on) const PositionedDirectional(top: 6, end: 6, child: CircleAvatar(radius: 12, backgroundColor: kOrange, child: Icon(Icons.check, size: 16, color: Colors.white))),
            ]),
            Padding(
              padding: const EdgeInsets.all(8),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(x.sameProduct ? 'نفس القطعة، لون تاني' : x.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy, fontSize: 12.5)),
                OrderVariantLine(color: x.color, size: x.size),
                const SizedBox(height: 2),
                Text(formatEgp(x.price), style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 13)),
                Text(_diff(x.diff), style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12, color: x.diff > 0 ? kMuted : kOk)),
              ]),
            ),
          ]),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.swap;
    final pick = _pick;
    final cancels = pick == -1 && s.only;
    final total = pick == null ? null : (pick >= 0 ? s.options[pick].total : s.removeTotal);
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kOrange, width: 1.5)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          Opacity(opacity: 0.55, child: OrderItemPhoto(image: s.image, size: 48)),
          const SizedBox(width: 10),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('القطعة دي خلصت من المحل', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
              Text(s.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted)),
              OrderVariantLine(color: s.color, size: s.size, extra: [if (s.qty > 1) 'x${s.qty}']),
            ]),
          ),
        ]),
        const SizedBox(height: 12),
        if (s.options.isEmpty)
          const Text('للأسف مفيش بديل قريب بمقاسك في المحل دلوقتي.', style: TextStyle(color: kMuted, height: 1.5))
        else ...[
          Text('اختار بديل من نفس المحل${s.size == null ? '' : ' وبنفس مقاسك'}:', style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
          const SizedBox(height: 8),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              for (var i = 0; i < s.options.length; i++) Padding(padding: const EdgeInsetsDirectional.only(end: 10), child: _option(i)),
            ]),
          ),
        ],
        const SizedBox(height: 10),
        OutlinedButton.icon(
          onPressed: _busy ? null : () => setState(() => _pick = -1),
          style: OutlinedButton.styleFrom(foregroundColor: kNavy, side: BorderSide(color: pick == -1 ? kOrange : kLine, width: 2)),
          icon: const Icon(Icons.delete_outline, size: 18, color: kMuted),
          label: Text(s.only ? 'مش عايز بديل، الغي الطلب' : 'كمّل من غيرها'),
        ),
        if (pick != null) ...[
          const SizedBox(height: 10),
          FilledButton(
            onPressed: _busy ? null : _send,
            child: Text(cancels ? 'أكّد إلغاء الطلب' : 'أكّد · الإجمالي ${formatEgp(total ?? 0)}'),
          ),
          if (!cancels && widget.basketCount > 1)
            const Padding(
              padding: EdgeInsets.only(top: 6),
              child: Text('ده إجمالي طلب المحل ده بس، من غير باقي السلة.', textAlign: TextAlign.center, style: TextStyle(color: kMuted, fontSize: 12)),
            ),
        ],
      ]),
    );
  }
}
