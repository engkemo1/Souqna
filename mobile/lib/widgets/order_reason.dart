import 'package:flutter/material.dart';

import '../theme.dart';

/// Why an order is cancelled. The keys match `server/src/lib/order-guard.js`.
const adminCancelReasons = <String, String>{
  'customer_changed': 'العميل غيّر رأيه',
  'no_answer': 'العميل مش بيرد',
  'refused': 'رفض الاستلام',
  'out_of_stock': 'القطعة مش متوفرة',
  'shipping_cost': 'مصاريف الشحن',
  'late': 'التأخير',
  'wrong_size': 'المقاس مش مناسب',
  'found_cheaper': 'لقى أرخص',
  'wrong_price': 'السعر كان غلط',
  'duplicate': 'طلب مكرر',
  'fake': 'طلب وهمي',
  'other': 'سبب تاني',
};

const shopCancelReasons = <String, String>{
  'out_of_stock': 'القطعة مش متوفرة',
  'customer_changed': 'العميل غيّر رأيه',
  'no_answer': 'العميل مش بيرد',
  'wrong_price': 'السعر كان غلط',
  'other': 'سبب تاني',
};

const shopperCancelReasons = <String, String>{
  'customer_changed': 'غيّرت رأيي',
  'shipping_cost': 'مصاريف الشحن عالية',
  'late': 'التوصيل هيتأخر',
  'wrong_size': 'المقاس أو اللون غلط',
  'found_cheaper': 'لقيته أرخص',
  'duplicate': 'طلبته مرتين بالغلط',
  'other': 'سبب تاني',
};

/// Asks for one reason. null = the person closed the sheet, so nothing should be cancelled.
Future<String?> pickOrderReason(BuildContext context, Map<String, String> reasons, {String title = 'سبب الإلغاء؟'}) => showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (s) => SafeArea(
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(s).height * 0.75),
          child: ListView(
            shrinkWrap: true,
            children: [
              Padding(padding: const EdgeInsets.fromLTRB(20, 0, 20, 8), child: Text(title, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16.5, color: kNavy))),
              for (final e in reasons.entries) ListTile(title: Text(e.value), onTap: () => Navigator.pop(s, e.key)),
            ],
          ),
        ),
      ),
    );

/// The trust level of a customer (green / yellow / red), as the server worked it out from the number's past orders.
class TrustChip extends StatelessWidget {
  const TrustChip({super.key, required this.level, required this.label, this.confirmed = false});

  final String level;
  final String label;
  final bool confirmed;

  Widget _chip(String text, IconData icon, Color c) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
        decoration: BoxDecoration(color: c.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(20)),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          Icon(icon, size: 14, color: c),
          const SizedBox(width: 4),
          Text(text, style: TextStyle(color: c, fontSize: 11.5, fontWeight: FontWeight.w800)),
        ]),
      );

  @override
  Widget build(BuildContext context) {
    if (label.isEmpty) return const SizedBox.shrink();
    return Wrap(spacing: 6, runSpacing: 6, children: [
      switch (level) {
        'green' => _chip(label, Icons.verified_user_outlined, kOk),
        'red' => _chip(label, Icons.gpp_maybe_outlined, kSale),
        _ => _chip(label, Icons.shield_outlined, const Color(0xFF9A5B00)),
      },
      if (confirmed) _chip('أكّد الطلب', Icons.verified_outlined, const Color(0xFF1A56C4)),
    ]);
  }
}

/// «استلم 3 · رفض 1»: the past orders behind the level.
String trustDetails(Object? trust) {
  if (trust is! Map) return '';
  if (trust['isNew'] == true) return 'أول طلب بالرقم ده';
  int n(String k) => trust[k] is num ? (trust[k] as num).toInt() : 0;
  return [
    if (n('delivered') > 0) 'استلم ${n('delivered')}',
    if (n('refused') > 0) 'رفض ${n('refused')}',
    if (n('failed') > 0) 'محاولات فاشلة ${n('failed')}',
    if (n('cancelled') > 0) 'ملغي ${n('cancelled')}',
  ].join(' · ');
}
