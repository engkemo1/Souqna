import 'package:flutter/material.dart';

import '../models/growth.dart';
import '../theme.dart';
import '../util/format.dart';
import '../widgets/app_chrome.dart';
import '../widgets/copy_code.dart';
import '../widgets/page_hero.dart';

/// "رصيد تويست": the shopper's unused personal coupons (cashback, invites, win-back).
class CreditsScreen extends StatelessWidget {
  const CreditsScreen({super.key, required this.items});

  final List<Credit> items;

  String _worth(Credit c) {
    if (c.type == 'percentage') return 'خصم ${c.value}%';
    if (c.type == 'free_shipping') return 'شحن مجاني';
    return 'خصم ${formatEgp(c.value)}';
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: brandAppBar(title: const Text('رصيد تويست')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          const PageHero(title: 'رصيدك جاهز', sub: 'انسخ الكود واكتبه في خانة كود الخصم وقت الطلب. كل كود بيتستخدم مرة واحدة.', art: 'st-coupon'),
          const SizedBox(height: 14),
          for (final c in items)
            Container(
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(_worth(c), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 18, color: kNavy)),
                  const SizedBox(height: 4),
                  Text(
                    [
                      c.kindLabel,
                      if (c.minSubtotal > 0) 'للطلبات من ${formatEgp(c.minSubtotal)}',
                      if (c.endsAt.isNotEmpty) 'لحد ${c.endsAt}',
                    ].join(' · '),
                    style: const TextStyle(color: kMuted, fontSize: 13),
                  ),
                  const SizedBox(height: 10),
                  CopyCode(c.code),
                ],
              ),
            ),
        ],
      ),
    );
  }
}
