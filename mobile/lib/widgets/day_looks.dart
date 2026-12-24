import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/growth.dart';
import '../screens/look_screen.dart';
import '../util/format.dart';
import 'net_image.dart';
import 'section_header.dart';

/// "لوك اليوم" on the home page. Hidden when the admin has no approved looks today.
class DayLooks extends StatefulWidget {
  const DayLooks({super.key});

  @override
  State<DayLooks> createState() => _DayLooksState();
}

class _DayLooksState extends State<DayLooks> {
  List<DayLook> _looks = const [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final looks = await context.read<Repository>().dayLooks();
      if (mounted) setState(() => _looks = looks);
    } catch (_) {
      // an extra shelf: the page works without it
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_looks.isEmpty) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const SectionHeader(title: 'لوك اليوم'),
        SizedBox(
          height: 270,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            itemCount: _looks.length,
            separatorBuilder: (_, __) => const SizedBox(width: 12),
            itemBuilder: (context, i) => _card(context, _looks[i]),
          ),
        ),
      ],
    );
  }

  Widget _card(BuildContext context, DayLook look) {
    return SizedBox(
      width: 200,
      child: Material(
        borderRadius: BorderRadius.circular(20),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => LookScreen(look: look))),
          child: Stack(
            fit: StackFit.expand,
            children: [
              NetImage(url: look.cover ?? look.pieces.first.product.image?.url(preferred: 'md')),
              const DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(begin: Alignment.center, end: Alignment.bottomCenter, colors: [Colors.transparent, Color(0xCC03244D)]),
                ),
              ),
              PositionedDirectional(
                start: 12,
                end: 12,
                bottom: 12,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(look.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, height: 1.35)),
                    Text('${look.pieces.length} قطع · ${formatEgp(look.total)}', style: const TextStyle(color: Colors.white, fontSize: 12.5)),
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
