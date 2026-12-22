import 'package:flutter/material.dart';

import '../theme.dart';

/// A numbered form section, like the steps of the website's request forms.
class FormSection extends StatelessWidget {
  const FormSection({super.key, required this.number, required this.title, required this.child});

  final int number;
  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Container(
              width: 24,
              height: 24,
              alignment: Alignment.center,
              decoration: const BoxDecoration(color: kNavy, shape: BoxShape.circle),
              child: Text('$number', style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w700)),
            ),
            const SizedBox(width: 8),
            Text(title, style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy, fontSize: 15)),
          ],
        ),
        const SizedBox(height: 10),
        child,
      ],
    );
  }
}

/// The Egyptian mobile number rule the server enforces.
String? phoneError(String? v) {
  final digits = (v ?? '').replaceAll(RegExp(r'[^0-9]'), '');
  final normal = digits.startsWith('2') && digits.length == 12 ? digits.substring(1) : digits;
  return RegExp(r'^01[0-9]{9}$').hasMatch(normal) ? null : 'اكتب رقم موبايل مصري صحيح (01XXXXXXXXX)';
}

/// Shown after a request is sent.
class RequestSent extends StatelessWidget {
  const RequestSent({super.key, required this.number, required this.message, required this.onDone, this.extra});

  final String number;
  final String message;
  final VoidCallback onDone;
  final Widget? extra; // optional extra action shown above the button

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Container(
          padding: const EdgeInsets.all(24),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(24),
            border: Border.all(color: kLine),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 60,
                height: 60,
                decoration: const BoxDecoration(color: Color(0xFFDCFCE7), shape: BoxShape.circle),
                child: const Icon(Icons.check, color: kOk, size: 32),
              ),
              const SizedBox(height: 14),
              const Text('وصلنا طلبك', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: kNavy)),
              const SizedBox(height: 8),
              if (number.isNotEmpty)
                Text('رقم طلبك $number', textDirection: TextDirection.rtl, style: const TextStyle(fontWeight: FontWeight.w700)),
              const SizedBox(height: 6),
              Text(message, textAlign: TextAlign.center, style: const TextStyle(color: kMuted, height: 1.6)),
              const SizedBox(height: 18),
              if (extra != null) ...[extra!, const SizedBox(height: 10)],
              FilledButton(onPressed: onDone, child: const Text('تمام')),
            ],
          ),
        ),
      ),
    );
  }
}
