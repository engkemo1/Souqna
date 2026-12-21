import 'dart:async';

import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../state/buyer.dart';
import '../theme.dart';
import '../widgets/app_states.dart';

/// Sign in with a 6-digit code sent on WhatsApp (no password). A new number also gives its name.
class BuyerOtpScreen extends StatefulWidget {
  const BuyerOtpScreen({super.key, this.phone = '', this.autoSend = false});

  final String phone;

  /// Sends the code as soon as the screen opens (the number was already typed on the sign-in screen).
  final bool autoSend;

  @override
  State<BuyerOtpScreen> createState() => _BuyerOtpScreenState();
}

class _BuyerOtpScreenState extends State<BuyerOtpScreen> {
  late final _phone = TextEditingController(text: widget.phone);
  final _code = TextEditingController();
  final _name = TextEditingController();
  bool _sent = false;
  bool _isNew = false;
  bool _busy = false;
  int _wait = 0;
  Timer? _timer;
  String? _error;

  @override
  void initState() {
    super.initState();
    if (widget.autoSend) WidgetsBinding.instance.addPostFrameCallback((_) => _send());
  }

  @override
  void dispose() {
    _timer?.cancel();
    _phone.dispose();
    _code.dispose();
    _name.dispose();
    super.dispose();
  }

  String get _digits {
    final d = _phone.text.replaceAll(RegExp(r'[^0-9]'), '');
    return d.startsWith('20') && d.length == 12 ? '0${d.substring(2)}' : d;
  }

  String _msg(Object e) {
    final t = errorText(e);
    if (t.contains('not available')) return 'الدخول بواتساب مش متاح دلوقتي.';
    if (t.contains('Check the number')) return 'ماقدرناش نبعت الكود. اتأكد إن الرقم عليه واتساب.';
    if (t.contains('wait a little')) return 'استنى شوية قبل ما تطلب كود جديد.';
    if (t.contains('expired')) return 'الكود انتهى. اطلب كود جديد.';
    if (t.contains('not correct')) return 'الكود غلط.';
    if (t.contains('Too many wrong')) return 'محاولات غلط كتير. اطلب كود جديد.';
    if (t.contains('Too many')) return 'محاولات كتير. استنى شوية.';
    return t;
  }

  void _startTimer(int secs) {
    _timer?.cancel();
    setState(() => _wait = secs);
    _timer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (!mounted || _wait <= 1) {
        t.cancel();
        if (mounted) setState(() => _wait = 0);
      } else {
        setState(() => _wait--);
      }
    });
  }

  Future<void> _send() async {
    if (!RegExp(r'^01[0-9]{9}$').hasMatch(_digits)) {
      setState(() => _error = 'رقم الموبايل لازم يبقى 11 رقم ويبدأ بـ 01');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final r = await context.read<BuyerState>().sendCode(_digits);
      if (!mounted) return;
      setState(() {
        _sent = true;
        _isNew = r['isNew'] == true;
        _busy = false;
      });
      _startTimer((r['resendIn'] is num) ? (r['resendIn'] as num).toInt() : 60);
    } catch (e) {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = _msg(e);
        });
      }
    }
  }

  Future<void> _verify() async {
    if (_code.text.trim().length != 6) {
      setState(() => _error = 'اكتب الكود المكوّن من 6 أرقام');
      return;
    }
    if (_isNew && _name.text.trim().length < 2) {
      setState(() => _error = 'اكتب اسمك');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final done = await context.read<BuyerState>().verifyCode(_digits, _code.text.trim(), name: _name.text.trim());
      if (!mounted) return;
      if (done) {
        Navigator.of(context).pop(true);
      } else {
        setState(() {
          _isNew = true;
          _busy = false;
          _error = 'الرقم جديد. اكتب اسمك عشان نكمّل.';
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = _msg(e);
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(backgroundColor: Colors.white),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 32),
        children: [
          Center(
            child: Container(
              width: 76,
              height: 76,
              decoration: BoxDecoration(color: const Color(0xFFE8F8EE), borderRadius: BorderRadius.circular(24)),
              child: const Icon(LucideIcons.messageCircle, size: 36, color: Color(0xFF128C4A)),
            ),
          ),
          const SizedBox(height: 16),
          const Text('دخول بكود واتساب', textAlign: TextAlign.center, style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: kNavy)),
          const SizedBox(height: 6),
          Text(
            _sent ? 'بعتنا كود من 6 أرقام على واتساب $_digits' : 'هنبعتلك كود على واتساب. من غير كلمة سر.',
            textAlign: TextAlign.center,
            style: const TextStyle(color: kMuted, height: 1.5),
          ),
          const SizedBox(height: 22),
          TextField(
            controller: _phone,
            enabled: !_sent,
            keyboardType: TextInputType.phone,
            textDirection: TextDirection.ltr,
            decoration: const InputDecoration(labelText: 'رقم الموبايل', hintText: '01xxxxxxxxx', prefixIcon: Icon(LucideIcons.phone, size: 19)),
          ),
          if (_sent) ...[
            const SizedBox(height: 12),
            TextField(
              controller: _code,
              keyboardType: TextInputType.number,
              textDirection: TextDirection.ltr,
              textAlign: TextAlign.center,
              maxLength: 6,
              autofocus: true,
              style: const TextStyle(fontSize: 24, letterSpacing: 8, fontWeight: FontWeight.w800, color: kNavy),
              decoration: const InputDecoration(labelText: 'الكود', counterText: ''),
              onChanged: (v) {
                if (v.length == 6 && !_isNew && !_busy) _verify();
              },
            ),
            if (_isNew) ...[
              const SizedBox(height: 12),
              TextField(
                controller: _name,
                decoration: const InputDecoration(labelText: 'اسمك', prefixIcon: Icon(LucideIcons.user, size: 19)),
              ),
            ],
          ],
          if (_error != null)
            Padding(
              padding: const EdgeInsets.only(top: 10),
              child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w600)),
            ),
          const SizedBox(height: 18),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: kOrange),
            onPressed: _busy ? null : (_sent ? _verify : _send),
            child: _busy
                ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.4, color: Colors.white))
                : Text(_sent ? 'تأكيد ودخول' : 'ابعتلي الكود'),
          ),
          if (_sent)
            TextButton(
              onPressed: (_busy || _wait > 0) ? null : _send,
              child: Text(_wait > 0 ? 'إعادة الإرسال بعد $_wait ثانية' : 'ابعت الكود تاني'),
            ),
        ],
      ),
    );
  }
}
