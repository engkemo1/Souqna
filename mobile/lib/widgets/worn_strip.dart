import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/media.dart';
import '../models/product.dart';
import '../theme.dart';
import '../util/format.dart';
import 'net_image.dart';
import 'product_tile.dart';
import 'section_header.dart';

/// «لابسينها»: photos customers took of what they bought, each leading to the piece. Nothing is shown until there are enough of them.
class WornStrip extends StatefulWidget {
  const WornStrip({super.key});

  @override
  State<WornStrip> createState() => _WornStripState();
}

class _WornStripState extends State<WornStrip> {
  static const _enough = 6;
  List<({String name, int rating, MediaImage photo, ProductCard product})> _items = const [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final items = await context.read<Repository>().worn();
      if (mounted) setState(() => _items = items);
    } catch (_) {
      // an extra shelf: the page works without it
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_items.length < _enough) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const SectionHeader(title: 'لابسينها'),
        const Padding(padding: EdgeInsets.fromLTRB(16, 0, 16, 10), child: Text('صور حقيقية من عملاء اشتروا. دوس على الصورة تشوف القطعة.', style: TextStyle(color: kMuted, fontSize: 12.5))),
        SizedBox(
          height: 196 + 66 * MediaQuery.textScalerOf(context).scale(1),
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            itemCount: _items.length,
            separatorBuilder: (_, __) => const SizedBox(width: 12),
            itemBuilder: (context, i) {
              final x = _items[i];
              return SizedBox(
                width: 146,
                child: Material(
                  color: Colors.white,
                  clipBehavior: Clip.antiAlias,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18), side: const BorderSide(color: kLine)),
                  child: InkWell(
                    onTap: () => openProduct(context, x.product),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Expanded(child: NetImage.media(x.photo)),
                        Padding(
                          padding: const EdgeInsets.fromLTRB(10, 6, 10, 6),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text('${x.name} ${'★' * x.rating}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5, height: 1.4, color: kMuted)),
                              Text(x.product.name.pick(), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, height: 1.4)),
                              Text(formatEgp(x.product.price), maxLines: 1, style: const TextStyle(fontSize: 13, height: 1.4, fontWeight: FontWeight.w700, color: kNavy)),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}
