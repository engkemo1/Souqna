import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../theme.dart';
import '../util/phone.dart';

/// What the shopper wrote about the gift. Lives in the checkout page.
class GiftDraft {
  bool on = false;
  bool direct = false;
  final to = TextEditingController();
  final phone = TextEditingController();
  final message = TextEditingController();

  Map<String, dynamic>? toJson() => !on
      ? null
      : {
          'way': direct ? 'direct' : 'self',
          if (direct) 'to': to.text.trim(),
          if (direct) 'phone': phone.text.trim(),
          'message': message.text.trim(),
        };

  void dispose() {
    to.dispose();
    phone.dispose();
    message.dispose();
  }
}

/// «ابعتها هدية»: a written card and no price inside. Either the shopper gives it himself, or it goes straight to the other person and nobody asks them for money.
class GiftFields extends StatelessWidget {
  const GiftFields({super.key, required this.gift, required this.onChanged});

  final GiftDraft gift;
  final VoidCallback onChanged;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.fromLTRB(14, 6, 14, 8),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              value: gift.on,
              onChanged: (v) {
                gift.on = v;
                onChanged();
              },
              secondary: const Icon(LucideIcons.gift, color: kOrange),
              title: const Text('ابعتها هدية', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
              subtitle: const Text('كارت مكتوب بكلامك، ومن غير سعر جوه الكيس. من غير رسوم زيادة.', style: TextStyle(color: kMuted, fontSize: 12.5, height: 1.5)),
            ),
            if (gift.on) ...[
              const Divider(height: 18, color: kLine),
              for (final (direct, label, hint) in const [
                (false, 'هستلمها وأديها بنفسي', 'بتدفع عند الاستلام عادي'),
                (true, 'توصل للشخص على طول', 'هنكلمك الأول نتفق نستلم منك الفلوس إزاي'),
              ])
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  onTap: () {
                    gift.direct = direct;
                    onChanged();
                  },
                  leading: Icon(gift.direct == direct ? Icons.radio_button_checked_rounded : Icons.radio_button_off_rounded, color: gift.direct == direct ? kOrange : kMuted),
                  title: Text(label, style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy, fontSize: 14.5)),
                  subtitle: Text(hint, style: const TextStyle(color: kMuted, fontSize: 12.5)),
                ),
              if (gift.direct) ...[
                Container(
                  margin: const EdgeInsets.only(bottom: 12),
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(14)),
                  child: const Text('اكتب فوق عنوان الشخص اللي هيستلم، وخلّي الاسم والموبايل بتوعك إنت. مش هنطلب منه أي فلوس.', style: TextStyle(fontSize: 13, height: 1.6)),
                ),
                TextFormField(
                  controller: gift.to,
                  maxLength: 60,
                  validator: (v) => gift.on && gift.direct && (v ?? '').trim().length < 2 ? 'اكتب اسم اللي هيستلم' : null,
                  decoration: const InputDecoration(labelText: 'اسم اللي هيستلم', counterText: ''),
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: gift.phone,
                  keyboardType: TextInputType.phone,
                  maxLength: 11,
                  inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9٠-٩]'))],
                  validator: (v) => gift.on && gift.direct && !isEgMobile(v ?? '') ? 'اكتب موبايله صح: 11 رقم' : null,
                  decoration: const InputDecoration(labelText: 'موبايله', hintText: '01xxxxxxxxx', counterText: ''),
                ),
                const SizedBox(height: 12),
              ],
              TextFormField(
                controller: gift.message,
                maxLines: 2,
                maxLength: 200,
                decoration: const InputDecoration(labelText: 'نكتب إيه على الكارت؟ (اختياري)', hintText: 'كل سنة وإنتي طيبة يا ماما', counterText: ''),
              ),
              const SizedBox(height: 8),
            ],
          ],
        ),
      );
}
