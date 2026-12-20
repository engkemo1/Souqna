import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/promo.dart';
import '../theme.dart';
import 'net_image.dart';
import 'section_header.dart';

/// Banners the admin panel manages. [placement] is a featured slot such as `market_top`;
/// with placement `ads` it shows the homepage ads section instead.
class PromoBanners extends StatefulWidget {
  const PromoBanners({super.key, required this.placement, required this.onOpen, this.title});

  final String placement;
  final String? title;
  final void Function(AdBanner banner) onOpen;

  @override
  State<PromoBanners> createState() => _PromoBannersState();
}

class _PromoBannersState extends State<PromoBanners> {
  late final Future<List<AdBanner>> _future = _load();

  Future<List<AdBanner>> _load() async {
    final repo = context.read<Repository>();
    try {
      return widget.placement == 'ads' ? await repo.homepageAds() : await repo.featured(widget.placement);
    } catch (_) {
      return const <AdBanner>[];
    }
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<AdBanner>>(
      future: _future,
      builder: (context, snap) {
        final items = snap.data ?? const <AdBanner>[];
        if (items.isEmpty) return const SizedBox.shrink();
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (widget.title != null) SectionHeader(title: widget.title!),
            if (widget.title == null) const SizedBox(height: 14),
            SizedBox(
              height: 130,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 16),
                itemCount: items.length,
                separatorBuilder: (_, __) => const SizedBox(width: 12),
                itemBuilder: (context, i) => _Card(banner: items[i], onTap: () => widget.onOpen(items[i])),
              ),
            ),
          ],
        );
      },
    );
  }
}

class _Card extends StatelessWidget {
  const _Card({required this.banner, required this.onTap});

  final AdBanner banner;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final width = MediaQuery.sizeOf(context).width * 0.82;
    return SizedBox(
      width: width,
      child: Material(
        color: kNavy,
        borderRadius: BorderRadius.circular(20),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: banner.noClick ? null : onTap,
          child: Stack(
            fit: StackFit.expand,
            children: [
              NetImage(url: banner.imageUrl),
              const DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.bottomCenter,
                    end: Alignment.topCenter,
                    colors: [Color(0xCC000000), Color(0x00000000)],
                  ),
                ),
              ),
              Positioned(
                right: 16,
                left: 16,
                bottom: 14,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    if (banner.title.isNotEmpty)
                      Text(
                        banner.title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800, height: 1.25),
                      ),
                    if (banner.subtitle.isNotEmpty)
                      Text(
                        banner.subtitle,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(color: Colors.white70, fontSize: 12.5),
                      ),
                    if (banner.cta.isNotEmpty && !banner.noClick) ...[
                      const SizedBox(height: 8),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                        decoration: BoxDecoration(color: kOrange, borderRadius: BorderRadius.circular(999)),
                        child: Text(banner.cta, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 13)),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
