
import 'package:flutter/material.dart';

import '../models/story.dart';
import '../theme.dart';
import '../util/app_links.dart';
import '../widgets/net_image.dart';

Color _bg(String? hex) {
  final h = (hex ?? '').replaceFirst('#', '');
  final v = h.length == 6 ? int.tryParse(h, radix: 16) : null;
  return v == null ? kNavy : Color(0xFF000000 | v);
}

/// Full-screen stories: tap right/left to move, hold to pause, swipe down to close.
class StoryViewer extends StatefulWidget {
  const StoryViewer({super.key, required this.groups, required this.start});

  final List<StoryGroup> groups;
  final int start;

  @override
  State<StoryViewer> createState() => _StoryViewerState();
}

class _StoryViewerState extends State<StoryViewer> with SingleTickerProviderStateMixin {
  late final AnimationController _progress = AnimationController(vsync: this, duration: const Duration(seconds: 5));
  late int _group = widget.start;
  int _item = 0;

  StoryGroup get _g => widget.groups[_group];

  @override
  void initState() {
    super.initState();
    _progress.addStatusListener((s) {
      if (s == AnimationStatus.completed) _next();
    });
    _progress.forward();
  }

  @override
  void dispose() {
    _progress.dispose();
    super.dispose();
  }

  void _restart() => _progress
    ..reset()
    ..forward();

  void _next() {
    if (_item < _g.items.length - 1) {
      setState(() => _item++);
      _restart();
    } else if (_group < widget.groups.length - 1) {
      setState(() {
        _group++;
        _item = 0;
      });
      _restart();
    } else {
      Navigator.of(context).maybePop();
    }
  }

  void _prev() {
    if (_item > 0) {
      setState(() => _item--);
    } else if (_group > 0) {
      setState(() {
        _group--;
        _item = 0;
      });
    }
    _restart();
  }

  @override
  Widget build(BuildContext context) {
    final item = _g.items[_item];
    final width = MediaQuery.of(context).size.width;
    return Scaffold(
      backgroundColor: Colors.black,
      body: GestureDetector(
        onTapUp: (d) => d.localPosition.dx < width / 2 ? _next() : _prev(), // RTL: the right half goes back
        onLongPressStart: (_) => _progress.stop(),
        onLongPressEnd: (_) => _progress.forward(),
        onVerticalDragEnd: (d) {
          if ((d.primaryVelocity ?? 0) > 300) Navigator.of(context).maybePop();
        },
        child: Stack(
          fit: StackFit.expand,
          children: [
            Container(color: _bg(item.bg)),
            if (item.image != null) NetImage(url: item.image, fit: BoxFit.contain),
            const DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(colors: [Color(0x99000000), Colors.transparent, Colors.transparent, Color(0xB3000000)], stops: [0, 0.25, 0.6, 1], begin: Alignment.topCenter, end: Alignment.bottomCenter),
              ),
            ),
            SafeArea(
              child: Column(
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(10, 8, 10, 0),
                    child: Row(
                      children: [
                        for (var i = 0; i < _g.items.length; i++)
                          Expanded(
                            child: Container(
                              margin: const EdgeInsets.symmetric(horizontal: 2),
                              height: 3,
                              child: ClipRRect(
                                borderRadius: BorderRadius.circular(3),
                                child: i < _item
                                    ? const ColoredBox(color: Colors.white)
                                    : i == _item
                                        ? AnimatedBuilder(
                                            animation: _progress,
                                            builder: (_, __) => LinearProgressIndicator(value: _progress.value, minHeight: 3, backgroundColor: Colors.white30, color: Colors.white),
                                          )
                                        : const ColoredBox(color: Colors.white30),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(12, 10, 6, 0),
                    child: Row(
                      children: [
                        CircleAvatar(
                          radius: 18,
                          backgroundColor: kNavy,
                          child: ClipOval(child: SizedBox(width: 36, height: 36, child: _g.logo != null ? NetImage(url: _g.logo) : const Icon(Icons.storefront_outlined, color: Colors.white, size: 20))),
                        ),
                        const SizedBox(width: 10),
                        Expanded(child: Text(_g.name, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800))),
                        IconButton(onPressed: () => Navigator.of(context).maybePop(), icon: const Icon(Icons.close, color: Colors.white)),
                      ],
                    ),
                  ),
                  const Spacer(),
                  if (item.caption.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
                      child: Text(item.caption, textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w700, height: 1.5)),
                    ),
                  if (item.ctaHref != null && item.ctaHref!.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
                      child: FilledButton(
                        onPressed: () {
                          _progress.stop();
                          openAppLink(context, item.ctaHref!).then((_) {
                            if (mounted) _progress.forward();
                          });
                        },
                        child: Text(item.ctaLabel == null || item.ctaLabel!.isEmpty ? 'افتح' : item.ctaLabel!),
                      ),
                    )
                  else
                    const SizedBox(height: 20),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
