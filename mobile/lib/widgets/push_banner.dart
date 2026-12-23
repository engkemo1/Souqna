import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';

import '../theme.dart';

/// An alert that arrives while the app is open: a clear banner with a bold title and the details below it.
void showPushBanner(BuildContext context, RemoteMessage message) {
  final n = message.notification;
  if (n == null) return;
  final title = n.title ?? '';
  final body = n.body ?? '';
  if (title.isEmpty && body.isEmpty) return;
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(
      duration: const Duration(seconds: 8),
      behavior: SnackBarBehavior.floating,
      backgroundColor: kNavy,
      content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
        if (title.isNotEmpty) Text(title, style: const TextStyle(fontWeight: FontWeight.w800, color: Colors.white)),
        if (body.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 2), child: Text(body, style: const TextStyle(color: Color(0xFFD5DCE8), height: 1.4))),
      ]),
    ));
}
