import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/promo.dart';
import '../theme.dart';

/// «عرض الساعة»: shown only while a deal is running. The server ends it on time; this is just the clock.
class HourDealBar extends StatefulWidget {
  const HourDealBar({super.key});

  @override
  State<HourDealBar> createState() => _HourDealBarState();
}

class _HourDealBarState extends State<HourDealBar> {
  HourDeal? _deal;
  Timer? _tick;
  Timer? _poll;
  int _now = DateTime.now().millisecondsSinceEpoch;

  @override
  void initState() {
    super.initState();
    _load();
    _poll = Timer.periodic(const Duration(minutes: 1), (_) => _load());
    _tick = Timer.periodic(const Duration(seconds: 1), (_) {
      if (_deal != null && mounted) setState(() => _now = DateTime.now().millisecondsSinceEpoch);
    });
  }

  Future<void> _load() async {
    try {
      final deal = await context.read<Repository>().hourDeal();
      if (mounted) setState(() => _deal = deal);
    } catch (_) {
      // A missing banner is fine; the home page works without it.
    }
  }

  @override
  void dispose() {
    _tick?.cancel();
    _poll?.cancel();
    super.dispose();
  }

  String _clock(int ms) {
    final s = (ms ~/ 1000).clamp(0, 359999);
    String two(int n) => n.toString().padLeft(2, '0');
    return '${two(s ~/ 3600)}:${two((s % 3600) ~/ 60)}:${two(s % 60)}';
  }

  @override
  Widget build(BuildContext context) {
    final deal = _deal;
    if (deal == null || deal.endsAt <= _now) return const SizedBox.shrink();
    return Container(
      margin: const EdgeInsets.fromLTRB(16, 14, 16, 0),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: const Color(0xFFFFF3EB),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: const Color(0xFFF8C9A8)),
      ),
      child: Row(
        children: [
          Image.asset('assets/brand/hour-deal.webp', width: 38, height: 38),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'عرض الساعة: خصم ${deal.offText}',
                  style: const TextStyle(fontWeight: FontWeight.w800, color: kOrangeInk),
                ),
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                      decoration: BoxDecoration(color: kNavy, borderRadius: BorderRadius.circular(8)),
                      child: Text(
                        _clock(deal.endsAt - _now),
                        textDirection: TextDirection.ltr,
                        style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 13),
                      ),
                    ),
                    if (deal.left != null && deal.left! <= 20) ...[
                      const SizedBox(width: 8),
                      Text('فاضل ${deal.left} استخدام', style: const TextStyle(color: kMuted, fontSize: 12)),
                    ],
                  ],
                ),
              ],
            ),
          ),
          OutlinedButton.icon(
            style: OutlinedButton.styleFrom(minimumSize: const Size(0, 38), backgroundColor: Colors.white),
            onPressed: () async {
              await Clipboard.setData(ClipboardData(text: deal.code));
              if (!context.mounted) return;
              ScaffoldMessenger.of(context)
                ..hideCurrentSnackBar()
                ..showSnackBar(const SnackBar(content: Text('اتنسخ الكود. استخدمه في السلة')));
            },
            icon: const Icon(Icons.copy, size: 16),
            label: Text(deal.code, textDirection: TextDirection.ltr),
          ),
        ],
      ),
    );
  }
}
