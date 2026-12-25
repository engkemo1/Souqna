import 'package:flutter/material.dart';

import '../theme.dart';
import 'net_image.dart';

/// The product photos: edge to edge, swiped sideways, with a progress line and a counter. A tap opens them full screen.
class ProductGallery extends StatelessWidget {
  const ProductGallery({super.key, required this.urls, this.previews = const [], required this.controller, required this.index, required this.onChanged});

  final List<String> urls;

  /// The small size of each photo: shown at once while the big one arrives.
  final List<String> previews;
  final PageController controller;
  final int index;
  final ValueChanged<int> onChanged;

  static double heightOf(BuildContext context) {
    final size = MediaQuery.sizeOf(context);
    final tall = size.width * 1.25;
    final limit = size.height * 0.62;
    return tall < limit ? tall : limit;
  }

  String? _preview(int i) => i < previews.length ? previews[i] : null;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: double.infinity,
      height: heightOf(context),
      child: urls.isEmpty
          ? const NetImage(url: null)
          : Stack(
              fit: StackFit.expand,
              children: [
                PageView.builder(
                  controller: controller,
                  itemCount: urls.length,
                  allowImplicitScrolling: true, // the next photo is ready before the swipe
                  onPageChanged: onChanged,
                  itemBuilder: (_, i) => GestureDetector(
                    onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => _FullGallery(urls: urls, start: i))),
                    child: NetImage(url: urls[i], preview: _preview(i)),
                  ),
                ),
                if (urls.length > 1) ...[
                  PositionedDirectional(
                    bottom: 40,
                    end: 14,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 4),
                      decoration: BoxDecoration(color: const Color(0x99000000), borderRadius: BorderRadius.circular(14)),
                      child: Text(
                        '${index + 1} / ${urls.length}',
                        textDirection: TextDirection.ltr,
                        style: const TextStyle(color: Colors.white, fontSize: 12.5, fontWeight: FontWeight.w700),
                      ),
                    ),
                  ),
                  if (urls.length <= 10)
                    PositionedDirectional(
                      bottom: 48,
                      start: 16,
                      child: Row(
                        children: [
                          for (var i = 0; i < urls.length; i++)
                            AnimatedContainer(
                              duration: const Duration(milliseconds: 220),
                              curve: Curves.easeOut,
                              margin: const EdgeInsetsDirectional.only(end: 5),
                              width: i == index ? 22 : 7,
                              height: 7,
                              decoration: BoxDecoration(
                                color: i == index ? kOrange : Colors.white,
                                borderRadius: BorderRadius.circular(4),
                                boxShadow: const [BoxShadow(color: Color(0x40000000), blurRadius: 4)],
                              ),
                            ),
                        ],
                      ),
                    ),
                ],
                // the page below starts as a rounded sheet over the photo
                const Positioned(
                  left: 0,
                  right: 0,
                  bottom: -1,
                  child: IgnorePointer(
                    child: SizedBox(
                      height: 25,
                      child: DecoratedBox(decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.vertical(top: Radius.circular(26)))),
                    ),
                  ),
                ),
              ],
            ),
    );
  }
}

/// Full-screen photos: swipe, pinch or double-tap to zoom, with a counter.
class _FullGallery extends StatefulWidget {
  const _FullGallery({required this.urls, required this.start});

  final List<String> urls;
  final int start;

  @override
  State<_FullGallery> createState() => _FullGalleryState();
}

class _FullGalleryState extends State<_FullGallery> {
  late final _page = PageController(initialPage: widget.start);
  late int _i = widget.start;

  @override
  void dispose() {
    _page.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        backgroundColor: Colors.black,
        foregroundColor: Colors.white,
        elevation: 0,
        title: widget.urls.length > 1 ? Text('${_i + 1} / ${widget.urls.length}', style: const TextStyle(fontSize: 15)) : null,
      ),
      body: PageView.builder(
        controller: _page,
        itemCount: widget.urls.length,
        onPageChanged: (i) => setState(() => _i = i),
        itemBuilder: (_, i) => _ZoomPhoto(url: widget.urls[i]),
      ),
    );
  }
}

class _ZoomPhoto extends StatefulWidget {
  const _ZoomPhoto({required this.url});

  final String url;

  @override
  State<_ZoomPhoto> createState() => _ZoomPhotoState();
}

class _ZoomPhotoState extends State<_ZoomPhoto> {
  final _controller = TransformationController();
  Offset _tap = Offset.zero;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _toggleZoom() {
    if (_controller.value.getMaxScaleOnAxis() > 1.05) {
      _controller.value = Matrix4.identity();
    } else {
      const scale = 2.5;
      final x = -_tap.dx * (scale - 1);
      final y = -_tap.dy * (scale - 1);
      _controller.value = Matrix4.identity()
        ..translateByDouble(x, y, 0, 1)
        ..scaleByDouble(scale, scale, scale, 1);
    }
  }

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onDoubleTapDown: (d) => _tap = d.localPosition,
      onDoubleTap: _toggleZoom,
      child: InteractiveViewer(
        transformationController: _controller,
        minScale: 1,
        maxScale: 4,
        child: Center(child: NetImage(url: widget.url, fit: BoxFit.contain, fullSize: true)),
      ),
    );
  }
}
