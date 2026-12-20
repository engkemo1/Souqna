import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../theme.dart';
import '../util/format.dart';
import 'track_screen.dart';

/// Shown after an order is placed. The number is copyable for the shopper's records.
class OrderDoneScreen extends StatelessWidget {
  const OrderDoneScreen({
    super.key,
    required this.number,
    required this.total,
    required this.trackToken,
  });

  final String number;
  final num total;
  final String trackToken;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(automaticallyImplyLeading: false, title: const Text('تم استلام طلبك')),
      body: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Icon(Icons.check_circle, size: 88, color: kOk),
            const SizedBox(height: 16),
            const Text(
              'شكراً! طلبك اتسجّل',
              style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 24),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16)),
              child: Column(
                children: [
                  const Text('رقم الطلب', style: TextStyle(color: kMuted)),
                  const SizedBox(height: 4),
                  SelectableText(
                    number,
                    style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, letterSpacing: 1),
                  ),
                  const SizedBox(height: 10),
                  Text('الإجمالي: ${formatEgp(total)}'),
                  const SizedBox(height: 6),
                  const Text('الدفع عند الاستلام', style: TextStyle(color: kMuted)),
                ],
              ),
            ),
            const SizedBox(height: 16),
            TextButton.icon(
              onPressed: () async {
                await Clipboard.setData(ClipboardData(text: number));
                if (!context.mounted) return;
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(content: Text('اتنسخ رقم الطلب')),
                );
              },
              icon: const Icon(Icons.copy_outlined),
              label: const Text('انسخ رقم الطلب'),
            ),
            const Spacer(),
            OutlinedButton.icon(
              onPressed: trackToken.isEmpty
                  ? null
                  : () => Navigator.of(context).push(
                        MaterialPageRoute<void>(builder: (_) => TrackScreen(token: trackToken)),
                      ),
              icon: const Icon(Icons.local_shipping_outlined),
              label: const Text('تابع طلبك'),
            ),
            const SizedBox(height: 10),
            FilledButton(
              onPressed: () => Navigator.of(context).popUntil((route) => route.isFirst),
              child: const Text('رجوع للرئيسية'),
            ),
          ],
        ),
      ),
    );
  }
}
