import 'package:flutter/material.dart';

import '../theme.dart';
import 'app_chrome.dart';

/// One question a screen, like the request pages of the website: how much is left on top, one button always in reach below.
/// The phone's back button goes one step back and keeps everything that was filled in.
class StepFlow extends StatelessWidget {
  const StepFlow({
    super.key,
    required this.name,
    required this.labels,
    required this.step,
    required this.onBack,
    required this.title,
    required this.button,
    required this.onNext,
    required this.children,
    this.hint,
    this.under,
    this.error,
    this.busy = false,
  });

  final String name;
  final List<String> labels;
  final int step; // 1-based
  final VoidCallback onBack;
  final String title;
  final String? hint;
  final String button;
  final VoidCallback? onNext;
  final String? under;
  final String? error;
  final bool busy;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop && !busy) onBack();
      },
      child: Scaffold(
        appBar: brandAppBar(title: Text(name)),
        body: Column(
          children: [
            Container(
              color: Colors.white,
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 10),
              child: Row(
                children: [
                  for (var i = 0; i < labels.length; i++)
                    Expanded(
                      child: Padding(
                        padding: EdgeInsetsDirectional.only(end: i == labels.length - 1 ? 0 : 6),
                        child: Column(
                          children: [
                            Container(
                              height: 6,
                              decoration: BoxDecoration(color: i < step ? kOrange : kLine, borderRadius: BorderRadius.circular(6)),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              labels[i],
                              maxLines: 1,
                              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: i + 1 == step ? kOrangeInk : kMuted),
                            ),
                          ],
                        ),
                      ),
                    ),
                ],
              ),
            ),
            const Divider(height: 1, color: kLine),
            Expanded(
              child: ListView(
                key: ValueKey(step), // every step starts from its top
                padding: const EdgeInsets.fromLTRB(16, 18, 16, 24),
                keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
                children: [
                  Text(
                    title,
                    style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w800, color: kNavy, height: 1.4),
                  ),
                  if (hint != null)
                    Padding(
                      padding: const EdgeInsets.only(top: 2),
                      child: Text(hint!, style: const TextStyle(color: kMuted, height: 1.6)),
                    ),
                  const SizedBox(height: 18),
                  ...children,
                ],
              ),
            ),
            Container(
              decoration: const BoxDecoration(
                color: Colors.white,
                border: Border(top: BorderSide(color: kLine)),
              ),
              child: SafeArea(
                top: false,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
                  child: Column(
                    children: [
                      if (error != null)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: Text(
                            error!,
                            textAlign: TextAlign.center,
                            style: const TextStyle(color: kSale, fontWeight: FontWeight.w700),
                          ),
                        ),
                      FilledButton(
                        onPressed: busy ? null : onNext,
                        child: busy ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white)) : Text(button),
                      ),
                      if (under != null)
                        Padding(
                          padding: const EdgeInsets.only(top: 6),
                          child: Text(
                            under!,
                            textAlign: TextAlign.center,
                            style: const TextStyle(color: kMuted, fontSize: 12.5),
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// A small heading of a question inside a step, with its answer under it.
class StepAsk extends StatelessWidget {
  const StepAsk(this.label, {super.key, required this.child, this.optional = false});

  final String label;
  final bool optional;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text.rich(
            TextSpan(
              text: label,
              children: [
                if (optional)
                  const TextSpan(
                    text: '  (اختياري)',
                    style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w400, color: kMuted),
                  ),
              ],
            ),
            style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: kNavy),
          ),
          const SizedBox(height: 10),
          child,
        ],
      ),
    );
  }
}

/// An answer to tap: orange when chosen, 44 high for the finger.
class StepChip extends StatelessWidget {
  const StepChip(this.label, {super.key, required this.on, required this.onTap, this.icon});

  final String label;
  final bool on;
  final VoidCallback onTap;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final color = on ? kOrangeInk : kNavy;
    return Semantics(
      button: true,
      selected: on,
      child: Material(
        color: on ? const Color(0xFFFFF3EB) : Colors.white,
        shape: StadiumBorder(side: BorderSide(color: on ? kOrange : kLine, width: 1.5)),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 15, vertical: 10),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (icon != null) ...[Icon(icon, size: 18, color: on ? kOrange : kMuted), const SizedBox(width: 6)],
                Text(
                  label,
                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: color, height: 1.5),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// What is about to be sent, with the way back to change it.
class StepSummary extends StatelessWidget {
  const StepSummary({super.key, required this.icon, required this.title, required this.text, required this.edit, required this.onEdit});

  final IconData icon;
  final String title;
  final String text;
  final String edit;
  final VoidCallback onEdit;

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 20),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: kLine),
      ),
      child: Row(
        children: [
          Container(
            width: 50,
            height: 50,
            decoration: BoxDecoration(color: const Color(0xFFFFF3EB), borderRadius: BorderRadius.circular(14)),
            child: Icon(icon, color: kOrange),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy),
                ),
                if (text.isNotEmpty)
                  Text(
                    text,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(color: kMuted, fontSize: 12.5, height: 1.5),
                  ),
              ],
            ),
          ),
          TextButton(onPressed: onEdit, child: Text(edit)),
        ],
      ),
    );
  }
}
