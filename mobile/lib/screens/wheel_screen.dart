import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../data/repository.dart';
import '../state/buyer.dart';
import '../theme.dart';
import '../widgets/app_states.dart';
import 'buyer_auth_screen.dart';

const _wheelPrefKey = 'wheel_prize';
const _sliceColors = [Color(0xFFF8620A), Color(0xFF0B2F63), Color(0xFFFFB23E), Color(0xFF1A4F9C), Color(0xFFF8620A)];

/// The prize saved on this phone after a spin: `label|code|expires`.
Future<({String label, String code, String expires})?> savedWheelPrize() async {
  final p = (await SharedPreferences.getInstance()).getString(_wheelPrefKey);
  if (p == null) return null;
  final parts = p.split('|');
  if (parts.length < 3 || parts[1].isEmpty) return null;
  return (label: parts[0], code: parts[1], expires: parts[2]);
}

String _short(String label) {
  if (label.contains('شحن')) return 'شحن مجاني';
  if (label.contains('حظ')) return 'حظ أوفر';
  return label.replaceFirst('خصم ', '');
}

/// «عجلة الجوايز»: spin once and win a coupon. The server draws the prize; the wheel then turns to land on it.
class WheelScreen extends StatefulWidget {
  const WheelScreen({super.key});

  @override
  State<WheelScreen> createState() => _WheelScreenState();
}

class _WheelScreenState extends State<WheelScreen> with SingleTickerProviderStateMixin {
  late final AnimationController _ctl = AnimationController(vsync: this, duration: const Duration(milliseconds: 5200));
  Future<Map<String, dynamic>>? _cfg;
  final _phone = TextEditingController();
  double _from = 0;
  double _to = 0;
  bool _spinning = false;
  String? _error;
  Map<String, dynamic>? _prize;
  bool _already = false;

  @override
  void initState() {
    super.initState();
    _cfg = context.read<Repository>().wheelConfig();
  }

  @override
  void dispose() {
    _ctl.dispose();
    _phone.dispose();
    super.dispose();
  }

  Future<void> _spin(List prizes, bool needsLogin) async {
    final buyer = context.read<BuyerState>();
    if (needsLogin && !buyer.signedIn) {
      final ok = await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => const BuyerAuthScreen()));
      if (ok != true || !mounted) return;
    }
    final phone = _phone.text.replaceAll(RegExp(r'[^0-9]'), '');
    if (!needsLogin && !RegExp(r'^01[0-9]{9}$').hasMatch(phone)) {
      setState(() => _error = 'اكتب رقم موبايل صحيح (11 رقم)');
      return;
    }
    setState(() {
      _spinning = true;
      _error = null;
      _prize = null;
    });
    try {
      final res = await context.read<Repository>().wheelSpin(phone);
      final prize = res['prize'] is Map ? Map<String, dynamic>.from(res['prize'] as Map) : <String, dynamic>{};
      final idx = prizes.indexWhere((p) => p is Map && p['key'] == prize['key']);
      final n = prizes.length;
      final sweep = 2 * math.pi / n;
      final slice = idx < 0 ? 0 : idx;
      // land the middle of the won slice under the pointer at the top, after a few full turns
      _from = (_to % (2 * math.pi));
      _to = _from + 2 * math.pi * 6 - ((slice + 0.5) * sweep) - _from % (2 * math.pi) + _from;
      _to = 2 * math.pi * 6 - ((slice + 0.5) * sweep);
      _from = 0;
      _already = res['already'] == true;
      await _ctl.forward(from: 0);
      HapticFeedback.heavyImpact();
      if (!_already && (prize['code'] ?? '').toString().isNotEmpty) {
        final prefs = await SharedPreferences.getInstance();
        await prefs.setString(_wheelPrefKey, '${prize['label']}|${prize['code']}|${prize['expires'] ?? ''}');
      }
      if (mounted) setState(() => _prize = prize);
    } catch (e) {
      final t = errorText(e);
      if (mounted) {
        setState(() => _error = t.contains('login_required') || t.contains('sign in')
            ? 'سجّل دخولك الأول عشان تلف العجلة.'
            : t.contains('phone_required') || t.contains('verified mobile')
                ? 'ضيف رقم موبايل لحسابك الأول.'
                : t.contains('Too many') ? 'محاولات كتير النهاردة. جرّب بكرة.' : t);
      }
    } finally {
      if (mounted) setState(() => _spinning = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kNavy,
      appBar: AppBar(backgroundColor: kNavy, foregroundColor: Colors.white, title: const Text('عجلة الجوايز', style: TextStyle(color: Colors.white))),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _cfg,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          final cfg = snap.data;
          final prizes = (cfg?['prizes'] is List) ? cfg!['prizes'] as List : const [];
          if (snap.hasError || cfg == null || cfg['enabled'] != true || prizes.length < 2) {
            return const Center(
              child: Padding(
                padding: EdgeInsets.all(32),
                child: Text('العجلة مش شغالة دلوقتي. تابعنا، هترجع قريب بجوايز جديدة.', textAlign: TextAlign.center, style: TextStyle(color: Colors.white, fontSize: 16, height: 1.7)),
              ),
            );
          }
          final needsLogin = cfg['needsLogin'] == true;
          final labels = [for (final p in prizes) _short((p as Map)['label']?.toString() ?? '')];
          return ListView(
            padding: const EdgeInsets.fromLTRB(20, 4, 20, 32),
            children: [
              const Text('لفّ واكسب جايزة!', textAlign: TextAlign.center, style: TextStyle(color: Colors.white, fontSize: 26, fontWeight: FontWeight.w900)),
              const SizedBox(height: 6),
              const Text('لفّة واحدة لكل حساب. الجايزة كوبون تستخدمه في طلبك.', textAlign: TextAlign.center, style: TextStyle(color: Color(0xFFC2CAD6), height: 1.5)),
              const SizedBox(height: 22),
              Center(
                child: SizedBox(
                  width: 300,
                  height: 318,
                  child: Stack(
                    alignment: Alignment.topCenter,
                    children: [
                      Positioned(
                        top: 18,
                        child: AnimatedBuilder(
                          animation: _ctl,
                          builder: (_, __) => Transform.rotate(
                            angle: _from + (_to - _from) * Curves.easeOutQuart.transform(_ctl.value),
                            child: CustomPaint(size: const Size(300, 300), painter: _WheelPainter(labels)),
                          ),
                        ),
                      ),
                      // the pointer
                      const Positioned(top: 0, child: Icon(Icons.arrow_drop_down_rounded, size: 54, color: Colors.white)),
                      // hub
                      Positioned(
                        top: 18 + 150 - 28,
                        child: Container(
                          width: 56,
                          height: 56,
                          decoration: BoxDecoration(color: Colors.white, shape: BoxShape.circle, border: Border.all(color: kNavy, width: 4)),
                          child: const Icon(LucideIcons.gift, color: kOrange, size: 24),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 18),
              if (_prize != null) _result(_prize!),
              if (_prize == null) ...[
                if (!needsLogin)
                  TextField(
                    controller: _phone,
                    keyboardType: TextInputType.phone,
                    textDirection: TextDirection.ltr,
                    style: const TextStyle(color: Colors.white),
                    decoration: InputDecoration(
                      hintText: 'رقم موبايلك 01xxxxxxxxx',
                      hintStyle: const TextStyle(color: Color(0xFF8FA3BF)),
                      filled: true,
                      fillColor: const Color(0x1AFFFFFF),
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide.none),
                    ),
                  ),
                if (_error != null)
                  Padding(padding: const EdgeInsets.only(top: 10), child: Text(_error!, textAlign: TextAlign.center, style: const TextStyle(color: Color(0xFFFFB4A8), fontWeight: FontWeight.w700))),
                const SizedBox(height: 14),
                FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: kOrange, minimumSize: const Size.fromHeight(56)),
                  onPressed: _spinning ? null : () => _spin(prizes, needsLogin),
                  child: Text(_spinning ? 'بتلف…' : (needsLogin && !context.watch<BuyerState>().signedIn ? 'سجّل دخول ولفّ' : 'لفّ العجلة'), style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w900)),
                ),
              ],
              const SizedBox(height: 20),
              const Text('الجوايز', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w800)),
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final p in prizes)
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                      decoration: BoxDecoration(color: const Color(0x1AFFFFFF), borderRadius: BorderRadius.circular(20)),
                      child: Text((p as Map)['label']?.toString() ?? '', style: const TextStyle(color: Colors.white, fontSize: 12.5)),
                    ),
                ],
              ),
            ],
          );
        },
      ),
    );
  }

  Widget _result(Map<String, dynamic> prize) {
    final code = (prize['code'] ?? '').toString();
    final label = (prize['label'] ?? '').toString();
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(24)),
      child: Column(
        children: [
          Image.asset(code.isEmpty ? 'assets/brand/st-tryagain.webp' : 'assets/brand/st-coupon.webp', height: 130, fit: BoxFit.contain),
          Text(_already ? 'إنت لفّيت قبل كده' : (code.isEmpty ? 'حظ أفضل المرة الجاية' : 'مبروك! كسبت'), style: const TextStyle(color: kMuted, fontWeight: FontWeight.w700)),
          const SizedBox(height: 4),
          Text(label, textAlign: TextAlign.center, style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w900, color: kOrange)),
          if ((prize['conditions'] ?? '').toString().isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(prize['conditions'].toString(), textAlign: TextAlign.center, style: const TextStyle(color: kMuted, fontSize: 12.5, height: 1.5)),
          ],
          if (code.isNotEmpty) ...[
            const SizedBox(height: 14),
            InkWell(
              onTap: () async {
                await Clipboard.setData(ClipboardData(text: code));
                if (!mounted) return;
                ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('اتنسخ الكود، حطّه في صفحة الطلب')));
              },
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
                decoration: BoxDecoration(color: const Color(0xFFFFF4EC), borderRadius: BorderRadius.circular(14), border: Border.all(color: kOrange, style: BorderStyle.solid)),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(code, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w900, letterSpacing: 2, color: kNavy)),
                    const SizedBox(width: 10),
                    const Icon(LucideIcons.copy, size: 18, color: kOrange),
                  ],
                ),
              ),
            ),
            if ((prize['expires'] ?? '').toString().isNotEmpty)
              Padding(padding: const EdgeInsets.only(top: 8), child: Text('صالح لحد ${prize['expires']}', style: const TextStyle(color: kMuted, fontSize: 12))),
          ],
          const SizedBox(height: 14),
          FilledButton(onPressed: () => Navigator.of(context).popUntil((r) => r.isFirst), child: const Text('كمّل تسوّق')),
        ],
      ),
    );
  }
}

class _WheelPainter extends CustomPainter {
  _WheelPainter(this.labels);

  final List<String> labels;

  @override
  void paint(Canvas canvas, Size size) {
    final c = size.center(Offset.zero);
    final r = size.width / 2;
    final n = labels.length;
    final sweep = 2 * math.pi / n;
    canvas.drawCircle(c, r, Paint()..color = Colors.white);
    final rect = Rect.fromCircle(center: c, radius: r - 8);
    for (var i = 0; i < n; i++) {
      var color = _sliceColors[i % _sliceColors.length];
      if (n > 1 && i == n - 1 && color == _sliceColors[0]) color = const Color(0xFFFFF1E3);
      canvas.drawArc(rect, -math.pi / 2 + i * sweep, sweep, true, Paint()..color = color);
      canvas.drawArc(rect, -math.pi / 2 + i * sweep, sweep, true, Paint()..color = Colors.white..style = PaintingStyle.stroke..strokeWidth = 2);
      final dark = color.computeLuminance() > 0.55;
      final tp = TextPainter(
        text: TextSpan(text: labels[i], style: TextStyle(color: dark ? kNavy : Colors.white, fontWeight: FontWeight.w900, fontSize: labels[i].length > 6 ? 13 : 17, fontFamily: kFont)),
        textDirection: TextDirection.rtl,
        maxLines: 1,
      )..layout(maxWidth: r * 0.6);
      canvas.save();
      canvas.translate(c.dx, c.dy);
      canvas.rotate(i * sweep + sweep / 2);
      canvas.translate(-tp.width / 2, -(r - 8) * 0.72 - tp.height / 2);
      tp.paint(canvas, Offset.zero);
      canvas.restore();
    }
    canvas.drawCircle(c, r - 4, Paint()..color = Colors.white..style = PaintingStyle.stroke..strokeWidth = 8);
  }

  @override
  bool shouldRepaint(_WheelPainter old) => old.labels != labels;
}
