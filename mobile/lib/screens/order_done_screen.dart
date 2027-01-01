import 'package:flutter/material.dart';
import '../widgets/app_chrome.dart';
import 'package:flutter/services.dart';

import '../config/contact.dart';
import '../models/order.dart';
import '../theme.dart';
import '../util/app_links.dart';
import '../util/format.dart';
import 'track_screen.dart';

/// Shown after an order is placed: what happens next, the order number, and ways to follow it.
class OrderDoneScreen extends StatelessWidget {
  const OrderDoneScreen({super.key, required this.orders});

  /// One order per store (a basket from three stores gives three orders).
  final List<PlacedOrder> orders;

  num get _total => orders.fold<num>(0, (s, o) => s + o.total);
  String get _numbers => orders.map((o) => o.number).join('، ');

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: brandAppBar(back: false, title: const Text('تم استلام طلبك')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          const SizedBox(height: 6),
          Center(
            child: Image.asset('assets/brand/st-confirmed.webp', width: 220, fit: BoxFit.contain),
          ),
          const SizedBox(height: 16),
          const Center(
            child: Text('شكراً! طلبك اتسجّل', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w900, color: kNavy)),
          ),
          const SizedBox(height: 6),
          Center(
            child: Text(
              orders.length > 1 ? 'اتسجّل ${orders.length} طلبات، واحد لكل محل.' : 'هنكلمك على رقمك نأكد الطلب.',
              style: const TextStyle(color: kMuted),
            ),
          ),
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
                for (var i = 0; i < orders.length; i++) ...[
                  if (i > 0) const Divider(height: 24, color: kLine),
                  _OrderRow(order: orders[i], showStore: orders.length > 1),
                ],
                const Divider(height: 24),
                Row(
                  children: [
                    const Text('الإجمالي', style: TextStyle(color: kMuted)),
                    const Spacer(),
                    Text(formatEgp(_total), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 17, color: kNavy)),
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
                _Step(3, 'تستلم وتدفع', 'الطلب يوصلك لحد بابك، وتدفع كاش للمندوب.', last: true),
              ],
            ),
          ),
          const SizedBox(height: 20),
          FilledButton.icon(
            onPressed: orders.isEmpty || orders.first.trackToken.isEmpty
                ? null
                : () => Navigator.of(context).push(
                      MaterialPageRoute<void>(builder: (_) => TrackScreen(token: orders.first.trackToken)),
                    ),
            icon: const Icon(Icons.local_shipping_outlined),
            label: Text(orders.length > 1 ? 'تابع أول طلب' : 'تابع طلبك'),
          ),
          if (orders.length > 1)
            const Padding(
              padding: EdgeInsets.only(top: 8),
              child: Text('كل طلباتك هتلاقيها في «طلباتي» من حسابك.', textAlign: TextAlign.center, style: TextStyle(color: kMuted, fontSize: 12.5)),
            ),
          const SizedBox(height: 10),
          OutlinedButton.icon(
            onPressed: () => openAppLink(
              context,
              Contact.whatsappLink('أهلاً، عندي سؤال عن ${orders.length > 1 ? 'طلباتي أرقام' : 'طلبي رقم'} $_numbers'),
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

/// One placed order: its number (copyable) and, when the basket had several stores, which store it is for.
class _OrderRow extends StatelessWidget {
  const _OrderRow({required this.order, required this.showStore});

  final PlacedOrder order;
  final bool showStore;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Text(showStore && order.storeName.isNotEmpty ? 'رقم الطلب · ${order.storeName}' : 'رقم الطلب', style: const TextStyle(color: kMuted)),
        const SizedBox(height: 4),
        SelectableText(
          order.number,
          style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w900, letterSpacing: 1, color: kNavy),
        ),
        TextButton.icon(
          onPressed: () async {
            await Clipboard.setData(ClipboardData(text: order.number));
            if (!context.mounted) return;
            ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('اتنسخ رقم الطلب')));
          },
          icon: const Icon(Icons.copy_outlined, size: 18),
          label: const Text('انسخ الرقم'),
        ),
        if (showStore) Text(formatEgp(order.total), style: const TextStyle(color: kMuted, fontWeight: FontWeight.w600)),
      ],
    );
  }
}
