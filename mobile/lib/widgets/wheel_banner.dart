import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../screens/wheel_screen.dart';
import '../theme.dart';

/// Home strip for the prize wheel. Hidden while the wheel is off; shows the won coupon once there is one.
class WheelBanner extends StatefulWidget {
  const WheelBanner({super.key});

  @override
  State<WheelBanner> createState() => _WheelBannerState();
}

class _WheelBannerState extends State<WheelBanner> {
  bool _on = false;
  ({String label, String code, String expires})? _win;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final cfg = await context.read<Repository>().wheelConfig().catchError((_) => <String, dynamic>{});
    final win = await savedWheelPrize();
    if (mounted) {
      setState(() {
        _on = cfg['enabled'] == true;
        _win = win;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!_on) return const SizedBox.shrink();
    final win = _win;
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 0),
      child: InkWell(
        borderRadius: BorderRadius.circular(22),
        onTap: () async {
          await Navigator.of(context).push(MaterialPageRoute(builder: (_) => const WheelScreen()));
          _load();
        },
        child: Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(22),
            gradient: const LinearGradient(begin: Alignment.topRight, end: Alignment.bottomLeft, colors: [Color(0xFFFF8A3D), kOrange]),
            boxShadow: const [BoxShadow(color: Color(0x40F8620A), blurRadius: 16, offset: Offset(0, 8))],
          ),
          child: Row(
            children: [
              Image.asset('assets/brand/st-wheel.webp', width: 62, height: 62, fit: BoxFit.contain),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(win != null ? 'جايزتك جاهزة: ${win.label}' : 'لفّ واكسب جايزة!', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontSize: 16.5, fontWeight: FontWeight.w900)),
                    const SizedBox(height: 2),
                    Text(win != null ? 'الكود ${win.code}' : 'عجلة الجوايز: خصومات وشحن مجاني', style: const TextStyle(color: Color(0xFFFFEBDD), fontSize: 12.5)),
                  ],
                ),
              ),
              const Icon(LucideIcons.chevronLeft, color: Colors.white, size: 20),
            ],
          ),
        ),
      ),
    );
  }
}
