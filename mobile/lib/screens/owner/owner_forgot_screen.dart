import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../api/api_client.dart';
import '../../config/contact.dart';
import '../../data/repository.dart';
import '../../state/session.dart';
import '../../theme.dart';
import '../../util/phone.dart';
import '../../widgets/app_states.dart';
import '../../widgets/auth_shell.dart';

/// «نسيت الباسورد» for a shop: its email or mobile, a code on the owner's WhatsApp, a new password, and it is in.
/// The WhatsApp button stays for the shops a code cannot reach. Same flow as the website's Forgot.jsx.
class OwnerForgotScreen extends StatefulWidget {
  const OwnerForgotScreen({super.key, this.login = ''});

  final String login;

  @override
  State<OwnerForgotScreen> createState() => _OwnerForgotScreenState();
}

class _OwnerForgotScreenState extends State<OwnerForgotScreen> {
  late final _login = TextEditingController(text: widget.login);
  final _code = TextEditingController();
  final _password = TextEditingController();
  Timer? _timer;
  int _wait = 0;
  String? _email; // set once a code was sent
  String _to = '';
  bool _busy = false;
  bool _hide = true;
  String? _loginError;
  String? _codeError;
  String? _passwordError;
  String? _error;

  static const _words = <String, String>{
    'no_account': 'مفيش محل بالإيميل أو الرقم ده. راجعه وجرّب تاني.',
    'reset_ask_twist': 'مقدرناش نبعت كود للمحل ده. كلّمنا واتساب ونحلها معاك.',
    'reset_ask_owner': 'ده حساب موظف. صاحب المحل يقدر يديك باسورد جديد من «الموظفين».',
    'otp_wrong': 'الكود مش صح. راجعه.',
    'otp_expired': 'الكود خلص وقته. اطلب كود جديد.',
    'otp_locked': 'محاولات كتير غلط. اطلب كود جديد.',
    'too_many_attempts': 'محاولات كتير. استنى شوية وجرّب تاني.',
  };
  static String _say(Object e) => e is ApiException ? (_words[e.code] ?? errorText(e)) : errorText(e);

  @override
  void dispose() {
    _timer?.cancel();
    _login.dispose();
    _code.dispose();
    _password.dispose();
    super.dispose();
  }

  void _count(int seconds) {
    _timer?.cancel();
    setState(() => _wait = seconds);
    _timer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (_wait <= 1) t.cancel();
      if (mounted) setState(() => _wait--);
    });
  }

  Future<void> _send() async {
    if (_busy) return;
    final who = readLoginName(_login.text);
    if (who.email == null) {
      setState(() => _loginError = who.problem);
      return;
    }
    FocusScope.of(context).unfocus();
    setState(() {
      _busy = true;
      _loginError = _codeError = _passwordError = _error = null;
    });
    try {
      final r = await context.read<Repository>().sendOwnerReset(who.email!);
      if (!mounted) return;
      setState(() {
        _email = who.email;
        _to = '${r['to'] ?? ''}';
        _code.clear();
      });
      _count(r['resendIn'] is num ? (r['resendIn'] as num).toInt() : 60);
    } catch (e) {
      if (!mounted) return;
      if (e is ApiException && e.code == 'otp_wait') {
        setState(() => _email = who.email); // one was sent a moment ago: it still works
        if (_wait == 0) _count(60);
      } else {
        setState(() => _error = _say(e));
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _save() async {
    if (_busy) return;
    final code = _code.text.trim();
    setState(() {
      _codeError = code.length == 6 ? null : 'اكتب الكود (6 أرقام)';
      _passwordError = _password.text.trim().length >= 8 ? null : '8 حروف أو أكتر';
      _error = null;
    });
    if (_codeError != null || _passwordError != null) return;
    setState(() => _busy = true);
    try {
      await context.read<SessionState>().resetPassword(_email!, code, _password.text);
      TextInput.finishAutofillContext(); // lets the phone offer to save the new password
      if (mounted) Navigator.of(context).popUntil((r) => r.isFirst); // the shop area is already open underneath
    } catch (e) {
      if (!mounted) return;
      final aboutCode = e is ApiException && const ['otp_wrong', 'otp_expired', 'otp_locked'].contains(e.code);
      setState(() {
        _busy = false;
        if (aboutCode) {
          _codeError = _say(e);
        } else {
          _error = _say(e);
        }
      });
    }
  }

  Widget _main(String label, VoidCallback onTap) => SizedBox(
        height: 52,
        child: FilledButton(
          onPressed: _busy ? null : onTap,
          child: _busy ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : Text(label, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final sent = _email != null;
    return AuthShell(
      title: 'نسيت الباسورد؟',
      subtitle: !sent
          ? 'هنبعتلك كود على واتساب المحل، وتختار باسورد جديد'
          : _to.isEmpty
              ? 'بعتنالك كود من شوية على واتساب المحل. اكتبه هنا'
              : 'بعتنا كود على واتساب المحل، الرقم اللي آخره $_to',
      icon: LucideIcons.keyRound,
      footer: 'بعد ما تغيّره، أي جهاز تاني كان فاتح حساب المحل هيخرج',
      child: AutofillGroup(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (!sent) ...[
              TextField(
                controller: _login,
                textDirection: TextDirection.ltr,
                autocorrect: false,
                keyboardType: TextInputType.emailAddress,
                autofillHints: const [AutofillHints.username],
                onSubmitted: (_) => _send(),
                decoration: InputDecoration(labelText: 'إيميل المحل أو رقم الموبايل', prefixIcon: const Icon(LucideIcons.mail, size: 19), errorText: _loginError),
              ),
              if (_error != null) AuthError(_error!),
              const SizedBox(height: 20),
              _main('ابعتلي الكود', _send),
            ] else ...[
              TextField(
                controller: _code,
                autofocus: true,
                keyboardType: TextInputType.number,
                textDirection: TextDirection.ltr,
                textAlign: TextAlign.center,
                maxLength: 6,
                autofillHints: const [AutofillHints.oneTimeCode],
                style: const TextStyle(fontSize: 24, letterSpacing: 8, fontWeight: FontWeight.w800, color: kNavy),
                decoration: InputDecoration(labelText: 'الكود', counterText: '', errorText: _codeError),
              ),
              const SizedBox(height: 14),
              TextField(
                controller: _password,
                obscureText: _hide,
                autocorrect: false,
                enableSuggestions: false,
                autofillHints: const [AutofillHints.newPassword],
                onSubmitted: (_) => _save(),
                decoration: InputDecoration(
                  labelText: 'الباسورد الجديد',
                  helperText: '8 حروف أو أكتر',
                  errorText: _passwordError,
                  prefixIcon: const Icon(LucideIcons.lock, size: 19),
                  suffixIcon: IconButton(tooltip: _hide ? 'اظهر' : 'اخفي', icon: Icon(_hide ? LucideIcons.eye : LucideIcons.eyeOff, size: 19), onPressed: () => setState(() => _hide = !_hide)),
                ),
              ),
              if (_error != null) AuthError(_error!),
              const SizedBox(height: 20),
              _main('غيّر الباسورد وادخل', _save),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  TextButton(
                    onPressed: _busy
                        ? null
                        : () => setState(() {
                              _email = null;
                              _error = _codeError = _passwordError = null;
                            }),
                    child: const Text('غيّر الحساب'),
                  ),
                  TextButton(onPressed: _busy || _wait > 0 ? null : _send, child: Text(_wait > 0 ? 'كود جديد بعد $_wait ث' : 'ابعت كود جديد')),
                ],
              ),
            ],
            const SizedBox(height: 10),
            TextButton.icon(
              onPressed: () => launchUrl(Uri.parse(Contact.whatsappLink('أهلاً Twist، نسيت باسورد لوحة المحل.${_login.text.trim().isEmpty ? '' : ' الحساب: ${_login.text.trim()}.'} محتاج باسورد جديد.')), mode: LaunchMode.externalApplication),
              icon: const Icon(LucideIcons.messageCircle, size: 17),
              label: Text(sent ? 'الكود موصلش؟ كلّمنا واتساب' : 'محتاج مساعدة؟ كلّمنا واتساب'),
            ),
          ],
        ),
      ),
    );
  }
}
