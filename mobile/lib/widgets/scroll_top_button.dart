import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../theme.dart';

/// A round "back to the top" arrow that fades in once the page has been scrolled down a little.
/// Use it as a Scaffold's floatingActionButton; [bottomInset] lifts it above a floating bottom bar.
class ScrollTopButton extends StatelessWidget {
  const ScrollTopButton({super.key, required this.controller, this.bottomInset = 0});

  final ScrollController controller;
  final double bottomInset;

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: controller,
      // built once: this runs on every step of a scroll, and only the size changes
      child: SizedBox(
        width: 46,
        height: 46,
        child: FloatingActionButton(
          heroTag: null,
          elevation: 3,
          backgroundColor: kNavy,
          foregroundColor: Colors.white,
          shape: const CircleBorder(),
          tooltip: 'لفوق',
          onPressed: () => controller.animateTo(0, duration: const Duration(milliseconds: 450), curve: Curves.easeOutCubic),
          child: const Icon(LucideIcons.arrowUp, size: 20),
        ),
      ),
      builder: (context, button) {
        final show = controller.hasClients && controller.offset > 600 && controller.position.userScrollDirection != ScrollDirection.reverse; // only when the shopper turns back up, so it never sits on the products
        return Padding(
          padding: EdgeInsets.only(bottom: bottomInset),
          child: AnimatedScale(
            scale: show ? 1 : 0,
            duration: const Duration(milliseconds: 180),
            curve: Curves.easeOut,
            child: ExcludeSemantics(excluding: !show, child: IgnorePointer(ignoring: !show, child: button)),
          ),
        );
      },
    );
  }
}
