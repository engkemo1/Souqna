import 'package:flutter/material.dart';

import '../models/growth.dart';
import '../theme.dart';
import '../util/format.dart';
import '../widgets/app_chrome.dart';
import '../widgets/net_image.dart';
import '../widgets/product_tile.dart';

/// One complete outfit: the photo, the pieces and the total. Tapping a piece opens it to choose the size and colour.
class LookScreen extends StatelessWidget {
  const LookScreen({super.key, required this.look});

  final DayLook look;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: brandAppBar(title: const Text('لوك اليوم')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (look.cover != null)
            ClipRRect(
              borderRadius: BorderRadius.circular(22),
              child: AspectRatio(aspectRatio: 4 / 5, child: NetImage(url: look.cover)),
            ),
          const SizedBox(height: 14),
          Text(look.title, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900, color: kNavy)),
          if (look.description.isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(look.description, style: const TextStyle(color: kMuted, height: 1.7)),
          ],
          const SizedBox(height: 10),
          Text('الطقم كله: ${formatEgp(look.total)}', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w900, color: kSale)),
          const SizedBox(height: 14),
          for (final p in look.pieces)
            Container(
              margin: const EdgeInsets.only(bottom: 10),
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
              clipBehavior: Clip.antiAlias,
              child: InkWell(
                onTap: () => openProduct(context, p.product),
                child: Row(
                  children: [
                    SizedBox(width: 86, height: 104, child: NetImage(url: p.product.image?.url(preferred: 'sm'))),
                    Expanded(
                      child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            if (p.label.isNotEmpty) Text(p.label, style: const TextStyle(color: kOrangeInk, fontSize: 12.5, fontWeight: FontWeight.w700)),
                            Text(p.product.name.pick(), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
                            const SizedBox(height: 4),
                            Text(formatEgp(p.product.price), style: const TextStyle(fontWeight: FontWeight.w800)),
                          ],
                        ),
                      ),
                    ),
                    const Padding(padding: EdgeInsets.all(12), child: Icon(Icons.chevron_right_rounded, color: kMuted)),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}
