import 'package:flutter/material.dart';

import '../models/story.dart';
import '../theme.dart';
import 'net_image.dart';

/// Round story rings at the top of the home page, like the website.
class StoryBar extends StatelessWidget {
  const StoryBar({super.key, required this.groups, required this.onOpen});

  final List<StoryGroup> groups;
  final void Function(int index) onOpen;

  @override
  Widget build(BuildContext context) {
    if (groups.isEmpty) return const SizedBox.shrink();
    return SizedBox(
      height: 74 + 24 * MediaQuery.textScalerOf(context).scale(1), // the name grows with the phone's font
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
        itemCount: groups.length,
        separatorBuilder: (_, __) => const SizedBox(width: 14),
        itemBuilder: (context, i) {
          final g = groups[i];
          return InkWell(
            borderRadius: BorderRadius.circular(16),
            onTap: () => onOpen(i),
            child: SizedBox(
              width: 64,
              child: Column(
                children: [
                  Container(
                    width: 58,
                    height: 58,
                    padding: const EdgeInsets.all(3),
                    decoration: const BoxDecoration(
                      shape: BoxShape.circle,
                      gradient: LinearGradient(colors: [kOrange, Color(0xFFFFB347)], begin: Alignment.topRight, end: Alignment.bottomLeft),
                    ),
                    child: Container(
                      padding: const EdgeInsets.all(2),
                      decoration: const BoxDecoration(color: Colors.white, shape: BoxShape.circle),
                      child: ClipOval(
                        child: g.logo != null
                            ? NetImage(url: g.logo)
                            : Container(
                                color: kNavy,
                                alignment: Alignment.center,
                                child: Text(g.name.isEmpty ? 'T' : g.name.characters.first, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800)),
                              ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(g.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: kNavy)),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}
