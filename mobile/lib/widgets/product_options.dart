import 'package:flutter/material.dart';

import '../theme.dart';
import 'net_image.dart';

const _faded = Color(0xFFA3ACB9);

/// One colour: the shop's own photo of it (or a round swatch) with its name written underneath.
/// A sold-out colour can still be opened to see its photos.
class ColorChoice extends StatelessWidget {
  const ColorChoice({super.key, required this.value, required this.name, required this.selected, required this.soldOut, required this.onTap, this.photoUrl});

  /// `#RRGGBB`, or a plain word from an old import.
  final String value;
  final String name;
  final bool selected;
  final bool soldOut;
  final VoidCallback onTap;
  final String? photoUrl;

  @override
  Widget build(BuildContext context) {
    final parsed = value.startsWith('#') ? int.tryParse(value.substring(1), radix: 16) : null;
    final swatch = parsed == null ? kLine : Color(0xFF000000 | parsed);
    final photo = photoUrl;
    final border = Border.all(color: selected ? kNavy : kLine, width: selected ? 2.2 : 1);
    final check = Icon(Icons.check_rounded, size: 19, color: photo == null && swatch.computeLuminance() > 0.6 ? kNavy : Colors.white);
    return Semantics(
      button: true,
      selected: selected,
      label: soldOut ? '$name، خلص' : name,
      excludeSemantics: true,
      onTap: onTap,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: SizedBox(
          width: 66,
          child: Column(
            children: [
              Opacity(
                opacity: soldOut ? 0.4 : 1,
                child: photo != null
                    ? Container(
                        width: 62,
                        height: 76,
                        padding: const EdgeInsets.all(2.5),
                        decoration: BoxDecoration(borderRadius: BorderRadius.circular(16), border: border),
                        child: ClipRRect(
                          borderRadius: BorderRadius.circular(12),
                          child: Stack(
                            fit: StackFit.expand,
                            children: [NetImage(url: photo), if (selected) ColoredBox(color: const Color(0x40000000), child: check)],
                          ),
                        ),
                      )
                    : Container(
                        width: 46,
                        height: 46,
                        padding: const EdgeInsets.all(3.5),
                        decoration: BoxDecoration(shape: BoxShape.circle, border: border),
                        child: DecoratedBox(
                          decoration: BoxDecoration(color: swatch, shape: BoxShape.circle, border: Border.all(color: Colors.black12)),
                          child: selected ? check : null,
                        ),
                      ),
              ),
              const SizedBox(height: 6),
              Text(
                name,
                maxLines: 2,
                textAlign: TextAlign.center,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 12.5,
                  height: 1.25,
                  fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                  color: soldOut ? _faded : (selected ? kNavy : kMuted),
                  decoration: soldOut ? TextDecoration.lineThrough : null,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// One size. A sold-out size is crossed out and cannot be picked.
class SizeChoice extends StatelessWidget {
  const SizeChoice({super.key, required this.label, required this.selected, required this.soldOut, required this.onTap, this.error = false});

  final String label;
  final bool selected;
  final bool soldOut;
  final VoidCallback onTap;

  /// The shopper tried to buy without a size: every box asks for attention.
  final bool error;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      selected: selected,
      enabled: !soldOut,
      label: soldOut ? '$label، خلص' : label,
      excludeSemantics: true,
      onTap: soldOut ? null : onTap,
      child: GestureDetector(
        onTap: soldOut ? null : onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 160),
          constraints: const BoxConstraints(minWidth: 54, minHeight: 46),
          padding: const EdgeInsets.symmetric(horizontal: 15, vertical: 11),
          decoration: BoxDecoration(
            color: selected ? kNavy : (soldOut ? kSurface : Colors.white),
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: selected ? kNavy : (error && !soldOut ? kSale : kLine), width: 1.4),
          ),
          child: Text(
            label,
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 14.5,
              fontWeight: FontWeight.w700,
              color: selected ? Colors.white : (soldOut ? _faded : kNavy),
              decoration: soldOut ? TextDecoration.lineThrough : null,
            ),
          ),
        ),
      ),
    );
  }
}
