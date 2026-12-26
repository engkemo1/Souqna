import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../state/session.dart';
import '../../theme.dart';
import '../../util/phone.dart';
import '../../widgets/app_states.dart';
import '../../widgets/auth_shell.dart';
import '../../api/api_client.dart';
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
  late final _email = TextEditingController(text: context.read<SessionState>().lastLogin);
  final _password = TextEditingController();
  bool _busy = false;
  bool _hidePassword = true;
  bool _arabic = false;
  String? _error;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy) return;
    FocusScope.of(context).unfocus();
    if (!(_form.currentState?.validate() ?? false)) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      // On success the owner app's root switches screens by itself; nothing to pop here.
      await context.read<SessionState>().login(readLoginName(_email.text).email!, _password.text);
      TextInput.finishAutofillContext(); // lets the phone offer to save the password
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  /// Opens WhatsApp to the Twist team with the shop's sign-in name already written.
  Future<void> _forgot() async {
    final messenger = ScaffoldMessenger.of(context);
    final email = readLoginName(_email.text).email;
    final text = 'أهلاً Twist، نسيت باسورد لوحة المحل.${email == null ? '' : ' الإيميل: $email.'} محتاج لينك باسورد جديد.';
    var opened = false;
    try {
      opened = await launchUrl(Uri.parse('https://wa.me/201206928670?text=${Uri.encodeComponent(text)}'), mode: LaunchMode.externalApplication);
    } catch (_) {}
    if (!opened) messenger.showSnackBar(const SnackBar(content: Text('واتساب مفتحش. كلّمنا على 01206928670')));
  }

  @override
  Widget build(BuildContext context) {
    final notice = context.watch<SessionState>().notice;
    return AuthShell(
      title: 'أهلاً يا صاحب المحل',
      subtitle: 'سجّل دخولك عشان تتابع طلباتك ومنتجاتك ومبيعاتك',
      icon: LucideIcons.store,
      footer: 'معندكش محل على تويست؟ افتح محلك مجاناً من تحت',
      child: AutofillGroup(
        child: Form(
        key: _form,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (notice != null && _error == null)
              Container(
                margin: const EdgeInsets.only(bottom: 14),
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(color: const Color(0xFFFFF6E0), borderRadius: BorderRadius.circular(12), border: Border.all(color: const Color(0xFFF5C26B))),
                child: Text(errorText(ApiException(0, notice, 'سجّل دخول تاني.')), style: const TextStyle(color: kNavy, fontSize: 13, fontWeight: FontWeight.w700)),
              ),
            TextFormField(
              controller: _email,
              textInputAction: TextInputAction.next,
              textDirection: TextDirection.ltr,
              autocorrect: false,
              enableSuggestions: false,
              keyboardType: TextInputType.emailAddress,
              autofillHints: const [AutofillHints.username, AutofillHints.email],
              decoration: const InputDecoration(labelText: 'إيميل المحل أو رقم الموبايل', helperText: 'لو إيميلك على تويست، اكتب الاسم اللي قبل \u2066@twist.com\u2069 بس', helperMaxLines: 2, prefixIcon: Icon(LucideIcons.mail, size: 19)),
              validator: (v) => readLoginName(v ?? '').problem,
            ),
            const SizedBox(height: 14),
            TextFormField(
              controller: _password,
              obscureText: _hidePassword,
              textInputAction: TextInputAction.done,
              autocorrect: false,
              enableSuggestions: false,
              onChanged: (v) {
                final arabic = RegExp('[\u0600-\u06ff]').hasMatch(v);
                if (arabic != _arabic) setState(() => _arabic = arabic);
              },
              autofillHints: const [AutofillHints.password],
              decoration: InputDecoration(
                labelText: 'الباسورد',
                helperText: _arabic ? 'الكيبورد عربي. غيّره لإنجليزي لو الباسورد إنجليزي.' : null,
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
                onPressed: _forgot,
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
      ),
    );
  }
}
