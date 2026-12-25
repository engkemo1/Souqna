import 'package:flutter/material.dart';

import '../models/market.dart';
import '../theme.dart';
import 'net_image.dart';
import 'section_header.dart';

/// The departments that do not get a shelf of their own on the home page: one photo and a name each, four in a row.
class MoreDepartments extends StatelessWidget {
  const MoreDepartments({super.key, required this.shelves, required this.onOpen});

  final List<Shelf> shelves;
  final ValueChanged<Shelf> onOpen;

  static const _inRow = 4;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SectionHeader(title: 'أقسام تانية'),
        for (var i = 0; i < shelves.length; i += _inRow)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 14),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                for (var j = i; j < i + _inRow; j++) ...[
                  if (j > i) const SizedBox(width: 10),
                  Expanded(child: j < shelves.length ? _tile(shelves[j]) : const SizedBox.shrink()),
                ],
              ],
            ),
          ),
      ],
    );
  }

  Widget _tile(Shelf shelf) {
    return Semantics(
      button: true,
      label: shelf.title,
      excludeSemantics: true,
      onTap: () => onOpen(shelf),
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () => onOpen(shelf),
        child: Column(
          children: [
            AspectRatio(
              aspectRatio: 1,
              child: ClipRRect(
                borderRadius: BorderRadius.circular(16),
                child: NetImage(url: shelf.items.first.image?.url(preferred: 'sm')),
              ),
            ),
            const SizedBox(height: 7),
            Text(
              shelf.title,
              maxLines: 2,
              textAlign: TextAlign.center,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 12.5, height: 1.3, fontWeight: FontWeight.w700, color: kNavy),
            ),
          ],
        ),
      ),
    );
  }
}
