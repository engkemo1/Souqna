import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../screens/favorites_screen.dart';
import '../state/favorites.dart';
import '../theme.dart';

/// App-bar heart: opens the favourites page and shows how many pieces are saved.
class FavButton extends StatelessWidget {
  const FavButton({super.key, this.light = false});

  final bool light;

  @override
  Widget build(BuildContext context) {
    final count = context.watch<FavoritesState>().count;
    return Padding(
      padding: const EdgeInsetsDirectional.only(end: 6),
      child: InkResponse(
        radius: 26,
        onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const FavoritesScreen())),
        child: Tooltip(
          message: 'المفضلة',
          child: Container(
            width: 42,
            height: 42,
            alignment: Alignment.center,
            decoration: BoxDecoration(color: light ? const Color(0x24FFFFFF) : const Color(0xFFEAF0F8), shape: BoxShape.circle),
            child: Badge(
              isLabelVisible: count > 0,
              backgroundColor: kOrange,
              textColor: Colors.white,
              label: Text('$count', style: const TextStyle(fontWeight: FontWeight.w800)),
              child: Icon(LucideIcons.heart, color: light ? Colors.white : kNavy, size: 21),
            ),
          ),
        ),
      ),
    );
  }
}
