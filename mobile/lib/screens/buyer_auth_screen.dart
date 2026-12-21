import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../state/buyer.dart';
import '../theme.dart';
import '../widgets/app_states.dart';
import '../widgets/brand.dart';
import 'buyer_otp_screen.dart';

/// Sign in or make an account (phone + password, like the website).
class BuyerAuthScreen extends StatefulWidget {
  const BuyerAuthScreen({super.key, this.startOnRegister = false});

  final bool startOnRegister;

  @override
  State<BuyerAuthScreen> createState() => _BuyerAuthScreenState();
}

class _BuyerAuthScreenState extends State<BuyerAuthScreen> {
  late bool _register = widget.startOnRegister;
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _password = TextEditingController();
  bool _hide = true;
  bool _passwordMode = false;
  bool _busy = false;
  String? _error;
  ({bool whatsapp, String? google}) _opts = (whatsapp: false, google: null);

  @override
  void initState() {
    super.initState();
    context.read<BuyerState>().options().then((o) {
      if (mounted) setState(() => _opts = o);
    });
  }

  Future<void> _google() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final ok = await context.read<BuyerState>().signInWithGoogle(_opts.google!);
      if (ok && mounted) {
        Navigator.of(context).pop(true);
        return;
      }
    } catch (e) {
      if (mounted) _error = 'تسجيل الدخول بجوجل ماتمش. ${errorText(e)}';
    }
    if (mounted) setState(() => _busy = false);
  }

  Future<void> _whatsapp() async {
    final phone = _digits(_phone.text);
    if (!RegExp(r'^01[0-9]{9}$').hasMatch(phone)) {
      setState(() => _error = 'رقم الموبايل لازم يبقى 11 رقم ويبدأ بـ 01');
      return;
    }
    setState(() => _error = null);
    final ok = await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => BuyerOtpScreen(phone: phone, autoSend: true)));
    if (ok == true && mounted) Navigator.of(context).pop(true);
  }

  @override
  void dispose() {
    _name.dispose();
    _phone.dispose();
    _password.dispose();
    super.dispose();
  }

  String _digits(String v) {
    final d = v.replaceAll(RegExp(r'[^0-9]'), '');
    return d.startsWith('20') && d.length == 12 ? '0${d.substring(2)}' : d;
  }

  Future<void> _submit() async {
    final phone = _digits(_phone.text);
    if (_register && _name.text.trim().length < 2) {
      setState(() => _error = 'اكتب اسمك');
      return;
    }
    if (!RegExp(r'^01[0-9]{9}$').hasMatch(phone)) {
      setState(() => _error = 'رقم الموبايل لازم يبقى 11 رقم ويبدأ بـ 01');
      return;
    }
    if (_password.text.length < (_register ? 6 : 1)) {
      setState(() => _error = _register ? 'كلمة السر 6 حروف على الأقل' : 'اكتب كلمة السر');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final buyer = context.read<BuyerState>();
    try {
      if (_register) {
        await buyer.register(_name.text.trim(), phone, _password.text);
      } else {
        await buyer.login(phone, _password.text);
      }
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = _message(e);
        });
      }
    }
  }

  String _message(Object e) {
    final text = errorText(e);
    if (text.contains('incorrect')) return 'رقم الموبايل أو كلمة السر غلط';
    if (text.contains('already has an account')) return 'الرقم ده عنده حساب. سجّل دخول بدل كده.';
    if (text.contains('Too many') || text.contains('rate')) return 'محاولات كتير. استنى شوية وحاول تاني.';
    if (text.contains('cannot sign in') || text.contains('cannot take')) return 'الحساب ده متوقف. كلّم الدعم على واتساب.';
    return text;
  }

  Widget _googleButton() => OutlinedButton(
        onPressed: _busy ? null : _google,
        style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(54), side: const BorderSide(color: kLine, width: 1.5), foregroundColor: kNavy),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Container(
              width: 26,
              height: 26,
              alignment: Alignment.center,
              decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: kLine)),
              child: const Text('G', style: TextStyle(fontWeight: FontWeight.w900, color: Color(0xFF4285F4), fontSize: 15, height: 1.1)),
            ),
            const SizedBox(width: 10),
            const Text('كمّل بحساب جوجل', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
          ],
        ),
      );

  /// One short screen like Amazon / Jumia: Google, or just the phone number (a WhatsApp code, no password).
  Widget _quickView() {
    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(backgroundColor: Colors.white),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 32),
        children: [
          const Center(child: BrandLogo(height: 54)),
          const SizedBox(height: 20),
          const Text('أهلاً بيك في تويست', textAlign: TextAlign.center, style: TextStyle(fontSize: 24, fontWeight: FontWeight.w800, color: kNavy)),
          const SizedBox(height: 6),
          const Text('سجّل دخولك أو افتح حساب في خطوة واحدة', textAlign: TextAlign.center, style: TextStyle(color: kMuted)),
          const SizedBox(height: 24),
          if (_opts.google != null) ...[
            _googleButton(),
            if (_opts.whatsapp) ...[
            const SizedBox(height: 16),
            const Row(
              children: [
                Expanded(child: Divider(color: kLine)),
                Padding(padding: EdgeInsets.symmetric(horizontal: 12), child: Text('أو بالموبايل', style: TextStyle(color: kMuted, fontSize: 12.5))),
                Expanded(child: Divider(color: kLine)),
              ],
            ),
            const SizedBox(height: 16),
            ],
          ],
          if (_opts.whatsapp) ...[
          TextField(
            controller: _phone,
            keyboardType: TextInputType.phone,
            textDirection: TextDirection.ltr,
            onSubmitted: (_) => _whatsapp(),
            decoration: const InputDecoration(labelText: 'رقم الموبايل', hintText: '01xxxxxxxxx', prefixIcon: Icon(LucideIcons.phone, size: 19)),
          ),
          if (_error != null)
            Padding(
              padding: const EdgeInsets.only(top: 10),
              child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w600)),
            ),
          const SizedBox(height: 14),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: kOrange, minimumSize: const Size.fromHeight(54)),
            onPressed: _busy ? null : _whatsapp,
            child: const Text('متابعة', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
          ),
          const SizedBox(height: 8),
          const Center(child: Text('هنبعتلك كود على واتساب، ومحتاجش كلمة سر', style: TextStyle(color: kMuted, fontSize: 12.5))),
          ],
          const SizedBox(height: 10),
          Center(
            child: TextButton(
              onPressed: () => setState(() {
                _passwordMode = true;
                _error = null;
              }),
              child: const Text('عندي كلمة سر', style: TextStyle(fontWeight: FontWeight.w700)),
            ),
          ),
          Center(child: TextButton(onPressed: () => Navigator.of(context).pop(false), child: const Text('كمّل من غير حساب', style: TextStyle(color: kMuted)))),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if ((_opts.whatsapp || _opts.google != null) && !_passwordMode) return _quickView();
    const perks = <(IconData, String)>[
      (LucideIcons.receipt, 'طلباتك محفوظة على أي موبايل'),
      (LucideIcons.heart, 'مفضلتك وتنبيهات نزول السعر'),
      (LucideIcons.truck, 'بياناتك جاهزة، طلب في ثواني'),
    ];
    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(backgroundColor: Colors.white),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 32),
        children: [
          const Center(child: BrandLogo(height: 54)),
          const SizedBox(height: 18),
          Text(
            _register ? 'أنشئ حسابك' : 'أهلاً بيك تاني',
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800, color: kNavy),
          ),
          const SizedBox(height: 6),
          Text(
            _register ? 'دقيقة واحدة وتبدأ تتسوق' : 'سجّل دخولك وكمّل من حيث وقفت',
            textAlign: TextAlign.center,
            style: const TextStyle(color: kMuted),
          ),
          const SizedBox(height: 18),
          Container(
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(16)),
            child: Row(
              children: [
                for (final (label, isReg) in [('تسجيل دخول', false), ('حساب جديد', true)])
                  Expanded(
                    child: GestureDetector(
                      onTap: () => setState(() {
                        _register = isReg;
                        _error = null;
                      }),
                      child: AnimatedContainer(
                        duration: const Duration(milliseconds: 180),
                        padding: const EdgeInsets.symmetric(vertical: 11),
                        decoration: BoxDecoration(
                          color: _register == isReg ? Colors.white : Colors.transparent,
                          borderRadius: BorderRadius.circular(12),
                          boxShadow: _register == isReg ? const [BoxShadow(color: Color(0x14000000), blurRadius: 8)] : null,
                        ),
                        child: Text(label, textAlign: TextAlign.center, style: TextStyle(fontWeight: FontWeight.w800, color: _register == isReg ? kNavy : kMuted)),
                      ),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 18),
          if (_register) ...[
            TextField(
              controller: _name,
              textInputAction: TextInputAction.next,
              decoration: const InputDecoration(labelText: 'الاسم', prefixIcon: Icon(LucideIcons.user, size: 19)),
            ),
            const SizedBox(height: 12),
          ],
          TextField(
            controller: _phone,
            keyboardType: TextInputType.phone,
            textDirection: TextDirection.ltr,
            textInputAction: TextInputAction.next,
            decoration: const InputDecoration(labelText: 'رقم الموبايل', hintText: '01xxxxxxxxx', prefixIcon: Icon(LucideIcons.phone, size: 19)),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _password,
            obscureText: _hide,
            textDirection: TextDirection.ltr,
            onSubmitted: (_) => _submit(),
            decoration: InputDecoration(
              labelText: 'كلمة السر',
              prefixIcon: const Icon(LucideIcons.lock, size: 19),
              suffixIcon: IconButton(
                icon: Icon(_hide ? LucideIcons.eye : LucideIcons.eyeOff, size: 19),
                onPressed: () => setState(() => _hide = !_hide),
              ),
            ),
          ),
          if (_error != null)
            Padding(
              padding: const EdgeInsets.only(top: 10),
              child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w600)),
            ),
          const SizedBox(height: 18),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: kOrange),
            onPressed: _busy ? null : _submit,
            child: _busy
                ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.4, color: Colors.white))
                : Text(_register ? 'إنشاء الحساب' : 'دخول'),
          ),
          if (_opts.whatsapp || _opts.google != null) ...[
            const SizedBox(height: 14),
            Center(
              child: TextButton(
                onPressed: () => setState(() {
                  _passwordMode = false;
                  _error = null;
                }),
                child: const Text('دخول سريع بجوجل أو كود واتساب', style: TextStyle(fontWeight: FontWeight.w700)),
              ),
            ),
          ],
          const SizedBox(height: 22),
          for (final p in perks)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 5),
              child: Row(
                children: [
                  Container(
                    width: 34,
                    height: 34,
                    decoration: BoxDecoration(color: const Color(0xFFFFF0E4), borderRadius: BorderRadius.circular(10)),
                    child: Icon(p.$1, size: 18, color: kOrange),
                  ),
                  const SizedBox(width: 10),
                  Expanded(child: Text(p.$2, style: const TextStyle(color: kNavy, fontWeight: FontWeight.w600))),
                ],
              ),
            ),
          const SizedBox(height: 6),
          Center(child: TextButton(onPressed: () => Navigator.of(context).pop(false), child: const Text('كمّل من غير حساب'))),
        ],
      ),
    );
  }
}
