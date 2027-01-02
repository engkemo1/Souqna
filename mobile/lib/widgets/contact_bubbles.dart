import 'package:flutter/material.dart';

import '../config/contact.dart';
import '../util/app_links.dart';

/// A round WhatsApp button that stays on the screen of the service pages. Use as a Scaffold's floatingActionButton.
/// It opens with the message already written: what he wants, what he wrote and chose, and the question. He can still change it inside WhatsApp.
/// Same as the website's `ContactBubbles.jsx`.
class ContactBubbles extends StatelessWidget {
  const ContactBubbles({super.key, required this.intro, required this.ask, this.said = '', this.answers = const []});

  final String intro;
  final String ask;
  final String said;

  /// What was chosen: (name, answer); the empty ones are left out.
  final List<(String, String)> answers;

  String get text {
    final words = said.trim();
    final body = [
      if (words.isNotEmpty) words.length > 700 ? words.substring(0, 700) : words,
      for (final a in answers)
        if (a.$2.trim().isNotEmpty) '${a.$1}: ${a.$2.trim()}',
    ];
    return body.isEmpty ? 'أهلاً Twist\n$intro.\n$ask' : 'أهلاً Twist\n$intro:\n\n${body.join('\n')}\n\n$ask';
  }

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: 'كلمنا على واتساب',
      child: Material(
        color: const Color(0xFF25D366),
        elevation: 5,
        shape: const CircleBorder(side: BorderSide(color: Colors.white, width: 3)),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => openAppLink(context, Contact.whatsappLink(text), external: true),
          child: const SizedBox(width: 58, height: 58, child: Icon(Icons.chat, color: Colors.white, size: 27, semanticLabel: 'كلمنا على واتساب')),
        ),
      ),
    );
  }
}
