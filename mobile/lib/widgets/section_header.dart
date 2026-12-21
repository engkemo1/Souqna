import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../theme.dart';

/// Title on the right, optional "عرض الكل" on the left (same pattern as the website shelves).
class SectionHeader extends StatelessWidget {
  const SectionHeader({super.key, required this.title, this.onSeeAll});

  final String title;
  final VoidCallback? onSeeAll;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 22, 16, 10),
      child: Row(
        children: [
          Container(
            width: 4,
            height: 20,
            decoration: BoxDecoration(color: kOrange, borderRadius: BorderRadius.circular(4)),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              title,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: kNavy),
            ),
          ),
          if (onSeeAll != null)
            TextButton.icon(onPressed: onSeeAll, iconAlignment: IconAlignment.end, icon: const Icon(LucideIcons.chevronLeft, size: 18), label: const Text('الكل')),
        ],
      ),
    );
  }
}
