import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../state/session.dart';
import '../../widgets/app_states.dart';
import '../../widgets/auth_shell.dart';
import 'owner_register_screen.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

/// Store-owner sign in. On success the root screen switches to the owner area.
class OwnerLoginScreen extends StatefulWidget {
  const OwnerLoginScreen({super.key});

  @override
  State<OwnerLoginScreen> createState() => _OwnerLoginScreenState();
}

class _OwnerLoginScreenState extends State<OwnerLoginScreen> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _busy = false;
  bool _hidePassword = true;
  String? _error;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!(_form.currentState?.validate() ?? false)) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      // On success the owner app's root switches screens by itself; nothing to pop here.
      final typed = _email.text.trim();
      await context.read<SessionState>().login(typed.contains('@') ? typed : '$typed@twist.com', _password.text);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return AuthShell(
      title: 'أهلاً يا صاحب المحل',
      subtitle: 'سجّل دخولك عشان تتابع طلباتك ومنتجاتك ومبيعاتك',
      icon: LucideIcons.store,
      footer: 'معندكش محل على تويست؟ افتح محلك مجاناً من تحت',
      child: Form(
        key: _form,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            TextFormField(
              controller: _email,
              keyboardType: TextInputType.emailAddress,
              autofillHints: const [AutofillHints.email],
              decoration: const InputDecoration(labelText: 'الإيميل', prefixIcon: Icon(LucideIcons.mail, size: 19)),
              validator: (v) => (v == null || v.trim().isEmpty) ? 'اكتب الإيميل' : null,
            ),
            const SizedBox(height: 14),
            TextFormField(
              controller: _password,
              obscureText: _hidePassword,
              autofillHints: const [AutofillHints.password],
              decoration: InputDecoration(
                labelText: 'الباسورد',
                prefixIcon: const Icon(LucideIcons.lock, size: 19),
                suffixIcon: IconButton(
                  tooltip: _hidePassword ? 'اظهر' : 'اخفي',
                  icon: Icon(_hidePassword ? LucideIcons.eye : LucideIcons.eyeOff, size: 19),
                  onPressed: () => setState(() => _hidePassword = !_hidePassword),
                ),
              ),
              validator: (v) => (v == null || v.isEmpty) ? 'اكتب الباسورد' : null,
              onFieldSubmitted: (_) => _submit(),
            ),
            if (_error != null) AuthError(_error!),
            const SizedBox(height: 6),
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: TextButton(
                onPressed: () => launchUrl(
                  Uri.parse('https://wa.me/201206928670?text=${Uri.encodeComponent('أهلاً Twist، نسيت باسورد لوحة المحل. محتاج لينك باسورد جديد.')}'),
                  mode: LaunchMode.externalApplication,
                ),
                child: const Text('نسيت الباسورد؟ كلّم تويست على واتساب'),
              ),
            ),
            const SizedBox(height: 22),
            SizedBox(
              height: 52,
              child: FilledButton(
                onPressed: _busy ? null : _submit,
                child: _busy
                    ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                    : const Text('دخول', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
              ),
            ),
            const SizedBox(height: 12),
            SizedBox(
              height: 52,
              child: OutlinedButton.icon(
                onPressed: _busy ? null : () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const OwnerRegisterScreen())),
                icon: const Icon(LucideIcons.store, size: 18),
                label: const Text('افتح محلك مجاناً', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
