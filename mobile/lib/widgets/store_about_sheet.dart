import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:url_launcher/url_launcher.dart';

import '../models/store.dart';
import '../theme.dart';
import '../util/format.dart';
import 'store_logo.dart';

const _days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

/// A handle, an @handle or a full address, as shops type them, to a link.
String _social(String host, String v) => v.startsWith('http') ? v : 'https://$host/${host == 'www.tiktok.com' ? '@' : ''}${v.replaceFirst('@', '')}';

/// «عن المحل»: the story, the address, this week's hours, the exchange and delivery terms, and the shop's pages.
Future<void> showStoreAbout(BuildContext context, Store store) => showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      backgroundColor: Colors.white,
      builder: (s) => ConstrainedBox(constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(s).height * .85), child: _About(store: store)),
    );

class _About extends StatelessWidget {
  const _About({required this.store});

  final Store store;

  Widget _row(IconData icon, String title, String text, {VoidCallback? onTap}) => InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 10),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Container(width: 38, height: 38, decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(12)), child: Icon(icon, size: 19, color: kNavy)),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(title, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 14)),
                Text(text, style: const TextStyle(color: kMuted, fontSize: 13, height: 1.6)),
              ]),
            ),
            if (onTap != null) const Padding(padding: EdgeInsets.only(top: 9), child: Icon(LucideIcons.chevronLeft, size: 18, color: kMuted)),
          ]),
        ),
      );

  @override
  Widget build(BuildContext context) {
    void open(String url) => launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
    final about = store.description.pick().trim();
    final address = store.address.pick().trim();
    final hours = store.hours;
    final today = DateTime.now().weekday % 7;
    final social = <(String, IconData, String)>[
      if (store.instagram.isNotEmpty) ('إنستجرام', Icons.camera_alt_outlined, _social('www.instagram.com', store.instagram)),
      if (store.facebook.isNotEmpty) ('فيسبوك', Icons.facebook_rounded, _social('www.facebook.com', store.facebook)),
      if (store.tiktok.isNotEmpty) ('تيك توك', Icons.music_note_rounded, _social('www.tiktok.com', store.tiktok)),
    ];
    return SafeArea(
      child: ListView(
        shrinkWrap: true,
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
        children: [
          Row(children: [
            StoreLogo(store: store, size: 52),
            const SizedBox(width: 12),
            Expanded(child: Text(store.name.pick(), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 18, color: kNavy))),
          ]),
          if (about.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 12), child: Text(about, style: const TextStyle(color: kNavy, height: 1.8, fontSize: 14))),
          const SizedBox(height: 8),
          if (address.isNotEmpty || store.mapUrl.isNotEmpty) _row(LucideIcons.mapPin, 'العنوان', address.isEmpty ? 'افتح المكان على الخريطة' : address, onTap: store.mapUrl.isEmpty ? null : () => open(store.mapUrl)),
          _row(LucideIcons.truck, 'التوصيل', [if (store.shippingFee != null) store.shippingFee == 0 ? 'توصيل مجاني' : 'من ${formatEgp(store.shippingFee!)}', if (store.freeShippingOver != null) 'مجاني فوق ${formatEgp(store.freeShippingOver!)}', 'الدفع عند الاستلام'].join(' · ')),
          _row(LucideIcons.refreshCw, 'الاستبدال', store.returnDays <= 0 ? 'مفيش استبدال، إلا لو القطعة وصلت بعيب' : 'خلال ${store.returnDays} يوم من الاستلام'),
          if (hours != null) ...[
            const Divider(height: 24),
            const Text('مواعيد العمل', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
            const SizedBox(height: 6),
            for (var i = 0; i < 7; i++)
              Container(
                padding: const EdgeInsets.symmetric(vertical: 7, horizontal: 10),
                decoration: BoxDecoration(color: i == today ? kSurface : null, borderRadius: BorderRadius.circular(10)),
                child: Row(children: [
                  Expanded(child: Text(_days[i], style: TextStyle(fontWeight: i == today ? FontWeight.w800 : FontWeight.w500, color: kNavy, fontSize: 13.5))),
                  Text(
                    hours.days[i].isEmpty ? 'إجازة' : hours.days[i].map((s) => '${StoreHours.clock(s.$1)} - ${StoreHours.clock(s.$2)}').join('  ·  '),
                    style: TextStyle(color: hours.days[i].isEmpty ? kSale : kMuted, fontSize: 13, fontWeight: i == today ? FontWeight.w700 : FontWeight.w500),
                  ),
                ]),
              ),
          ],
          if (social.isNotEmpty) ...[
            const Divider(height: 24),
            Wrap(spacing: 8, runSpacing: 4, children: [for (final x in social) ActionChip(avatar: Icon(x.$2, size: 17, color: kNavy), label: Text(x.$1), onPressed: () => open(x.$3))]),
          ],
        ],
      ),
    );
  }
}
