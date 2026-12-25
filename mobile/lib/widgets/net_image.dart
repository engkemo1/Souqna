import 'dart:math';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';

import '../models/media.dart';
import '../theme.dart';
import '../util/photo_cache.dart';

/// A photo from the network: kept on the phone (see [photoCache]) and decoded no bigger than the room it is shown in,
/// so long lists stay smooth and light on memory. A neutral box shows while it loads, an icon when it cannot.
class NetImage extends StatelessWidget {
  const NetImage({super.key, required this.url, this.fit = BoxFit.cover, this.preview, this.fullSize = false}) : media = null;

  /// Picks the smallest stored size of [media] that is still sharp in the room available: less data, same look.
  const NetImage.media(this.media, {super.key, this.fit = BoxFit.cover})
      : url = null,
        preview = null,
        fullSize = false;

  final String? url;
  final MediaImage? media;
  final BoxFit fit;

  /// A smaller size of the same photo, most likely already on the phone: shown until [url] arrives.
  final String? preview;

  /// Keep every pixel (a photo that can be zoomed).
  final bool fullSize;

  @override
  Widget build(BuildContext context) {
    if (media == null && (url ?? '').isEmpty) return Image.asset('assets/brand/ph-product.webp', fit: BoxFit.cover);
    final density = MediaQuery.devicePixelRatioOf(context);
    return LayoutBuilder(
      builder: (context, box) {
        final width = box.hasBoundedWidth ? box.maxWidth : 0.0;
        final height = box.hasBoundedHeight ? box.maxHeight : 0.0;
        final pixels = max(width, height) * density;
        final early = preview;
        return CachedNetworkImage(
          imageUrl: media?.best(width * density) ?? url!,
          cacheManager: photoCache,
          fit: fit,
          // in steps of 100, so nearly equal places share one decoded copy
          memCacheWidth: fullSize || pixels == 0 ? null : (pixels / 100).ceil() * 100,
          fadeInDuration: const Duration(milliseconds: 160),
          fadeOutDuration: const Duration(milliseconds: 160),
          placeholder: (_, __) => early == null ? const _Placeholder() : NetImage(url: early, fit: fit),
          errorWidget: (_, __, ___) => const _Placeholder(icon: Icons.broken_image_outlined),
        );
      },
    );
  }
}

class _Placeholder extends StatelessWidget {
  const _Placeholder({this.icon});

  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    return ColoredBox(
      color: kPlaceholder,
      child: icon == null ? null : Center(child: Icon(icon, color: kMuted)),
    );
  }
}
