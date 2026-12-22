import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../screens/notifications_screen.dart';
import '../theme.dart';

/// App-bar bell: opens the notifications page. Same round look as the heart and the basket.
class NotifButton extends StatelessWidget {
  const NotifButton({super.key});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsetsDirectional.only(end: 6),
      child: InkResponse(
        radius: 26,
        onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const NotificationsScreen())),
        child: Tooltip(
          message: 'الإشعارات',
          child: Container(
            width: 42,
            height: 42,
            alignment: Alignment.center,
            decoration: const BoxDecoration(color: Color(0xFFEAF0F8), shape: BoxShape.circle),
            child: const Icon(LucideIcons.bell, color: kNavy, size: 21),
          ),
        ),
      ),
    );
  }
}
