import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../config/contact.dart';
import '../theme.dart';
import '../util/app_links.dart';
import '../util/format.dart';
import 'track_screen.dart';

/// Shown after an order is placed: what happens next, the order number, and ways to follow it.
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
      backgroundColor: kBg,
      appBar: AppBar(automaticallyImplyLeading: false, title: const Text('تم استلام طلبك')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          const SizedBox(height: 6),
          Center(
            child: Container(
              width: 96,
              height: 96,
              decoration: const BoxDecoration(color: Color(0xFFEAF7EF), shape: BoxShape.circle),
              child: const Icon(Icons.check_rounded, size: 58, color: kOk),
            ),
          ),
          const SizedBox(height: 16),
          const Center(
            child: Text('شكراً! طلبك اتسجّل', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w900, color: kNavy)),
          ),
          const SizedBox(height: 6),
          const Center(child: Text('هنكلمك على رقمك نأكد الطلب.', style: TextStyle(color: kMuted))),
          const SizedBox(height: 20),
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: kLine),
            ),
            child: Column(
              children: [
                const Text('رقم الطلب', style: TextStyle(color: kMuted)),
                const SizedBox(height: 4),
                SelectableText(
                  number,
                  style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w900, letterSpacing: 1, color: kNavy),
                ),
                TextButton.icon(
                  onPressed: () async {
                    await Clipboard.setData(ClipboardData(text: number));
                    if (!context.mounted) return;
                    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('اتنسخ رقم الطلب')));
                  },
                  icon: const Icon(Icons.copy_outlined, size: 18),
                  label: const Text('انسخ الرقم'),
                ),
                const Divider(height: 24),
                Row(
                  children: [
                    const Text('الإجمالي', style: TextStyle(color: kMuted)),
                    const Spacer(),
                    Text(formatEgp(total), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 17, color: kNavy)),
                  ],
                ),
                const SizedBox(height: 6),
                const Row(
                  children: [
                    Icon(Icons.payments_outlined, size: 18, color: kOk),
                    SizedBox(width: 6),
                    Text('الدفع عند الاستلام', style: TextStyle(color: kOk, fontWeight: FontWeight.w700)),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20), border: Border.all(color: kLine)),
            child: const Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('إيه اللي هيحصل دلوقتي؟', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 15)),
                SizedBox(height: 12),
                _Step(1, 'بنأكد طلبك', 'فريقنا هيتصل بيك لتأكيد التفاصيل.'),
                _Step(2, 'بنجهّز ونشحن', 'المحل بيجهّز طلبك وتويست بتوصّله.'),
                _Step(3, 'تستلم وتعاين', 'جرّب ودفع كاش للمندوب بعد ما تتأكد.', last: true),
              ],
            ),
          ),
          const SizedBox(height: 20),
          FilledButton.icon(
            onPressed: trackToken.isEmpty
                ? null
                : () => Navigator.of(context).push(
                      MaterialPageRoute<void>(builder: (_) => TrackScreen(token: trackToken)),
                    ),
            icon: const Icon(Icons.local_shipping_outlined),
            label: const Text('تابع طلبك'),
          ),
          const SizedBox(height: 10),
          OutlinedButton.icon(
            onPressed: () => openAppLink(
              context,
              Contact.whatsappLink('أهلاً، عندي سؤال عن طلبي رقم $number'),
              external: true,
            ),
            icon: const Icon(Icons.chat_outlined, color: Color(0xFF1FA855)),
            label: const Text('كلّمنا على واتساب'),
          ),
          const SizedBox(height: 6),
          TextButton(
            onPressed: () => Navigator.of(context).popUntil((route) => route.isFirst),
            child: const Text('كمّل تسوّق'),
          ),
        ],
      ),
    );
  }
}

class _Step extends StatelessWidget {
  const _Step(this.n, this.title, this.body, {this.last = false});

  final int n;
  final String title;
  final String body;
  final bool last;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(bottom: last ? 0 : 12),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 28,
            height: 28,
            alignment: Alignment.center,
            decoration: const BoxDecoration(color: kOrange, shape: BoxShape.circle),
            child: Text('$n', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800)),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                Text(body, style: const TextStyle(color: kMuted, fontSize: 13, height: 1.5)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
