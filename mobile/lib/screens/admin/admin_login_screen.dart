import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../api/api_client.dart';
import '../../state/admin_session.dart';
import '../../widgets/app_states.dart';
import '../../widgets/auth_shell.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

/// Admin sign-in: the admin key, then the 6-digit code from the authenticator app.
class AdminLoginScreen extends StatefulWidget {
  const AdminLoginScreen({super.key});

  @override
  State<AdminLoginScreen> createState() => _AdminLoginScreenState();
}

class _AdminLoginScreenState extends State<AdminLoginScreen> {
  late final TextEditingController _key;
  final _code = TextEditingController();
  final _user = TextEditingController();
  final _pass = TextEditingController();
  bool _staff = false;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _key = TextEditingController(text: context.read<AdminSession>().savedKey);
  }

  @override
  void dispose() {
    _key.dispose();
    _code.dispose();
    _user.dispose();
    _pass.dispose();
    super.dispose();
  }

  String _message(Object e) {
    if (e is ApiException) {
      switch (e.code) {
        case 'bad_credentials':
          return 'اسم المستخدم أو الباسورد غلط.';
        case 'locked':
          return 'الحساب اتقفل مؤقتاً بعد محاولات غلط كتير. جرّب بعد ربع ساعة.';
        case 'unauthorized':
          return 'مفتاح الأدمن غلط.';
        case 'totp_required':
          return 'اكتب كود التأكيد من تطبيق الأوثنتيكاتور.';
        case 'bad_code':
          return e.message.toLowerCase().contains('already')
              ? 'الكود ده اتستخدم قبل كده. استنى الكود الجاي.'
              : 'الكود غلط.';
        case 'too_many_attempts':
          return 'محاولات كتير. استنى كام دقيقة وحاول تاني.';
        case 'ip_not_allowed':
          return 'الشبكة دي مش مسموح لها تدخل الأدمن.';
        case 'admin_disabled':
        case 'admin_totp_required':
          return 'إعدادات الأدمن على السيرفر ناقصة (ADMIN_KEY / ADMIN_TOTP_SECRET).';
      }
    }
    return errorText(e);
  }

  Future<void> _submitStaff() async {
    if (_user.text.trim().isEmpty || _pass.text.isEmpty) {
      setState(() => _error = 'اكتب اسم المستخدم والباسورد.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await context.read<AdminSession>().loginStaff(_user.text, _pass.text);
    } catch (e) {
      if (mounted) setState(() => _error = _message(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _submit() async {
    if (_staff) return _submitStaff();
    if (_key.text.trim().isEmpty) {
      setState(() => _error = 'اكتب مفتاح الأدمن.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await context.read<AdminSession>().login(_key.text, _code.text);
    } catch (e) {
      if (mounted) setState(() => _error = _message(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return AuthShell(
      title: 'Twist Admin',
      subtitle: 'لوحة تحكم تويست: المحلات والطلبات والاشتراكات',
      icon: LucideIcons.shieldCheck,
      footer: 'للإدارة فقط. متشاركش المفتاح مع حد',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (_staff) ...[
            TextField(
              controller: _user,
              textDirection: TextDirection.ltr,
              autocorrect: false,
              enableSuggestions: false,
              decoration: const InputDecoration(labelText: 'اسم المستخدم', prefixIcon: Icon(LucideIcons.userRound, size: 19)),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _pass,
              obscureText: true,
              enableSuggestions: false,
              autocorrect: false,
              onSubmitted: (_) => _busy ? null : _submit(),
              decoration: const InputDecoration(labelText: 'الباسورد', prefixIcon: Icon(LucideIcons.keyRound, size: 19)),
            ),
          ] else ...[
            TextField(
              controller: _key,
              obscureText: true,
              enableSuggestions: false,
              autocorrect: false,
              decoration: const InputDecoration(labelText: 'مفتاح الأدمن', prefixIcon: Icon(LucideIcons.keyRound, size: 19)),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _code,
              keyboardType: TextInputType.number,
              maxLength: 6,
              onSubmitted: (_) => _busy ? null : _submit(),
              decoration: const InputDecoration(
                labelText: 'كود التأكيد (لو متفعّل)',
                prefixIcon: Icon(LucideIcons.smartphone, size: 19),
                counterText: '',
              ),
            ),
          ],
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: TextButton(
              onPressed: _busy ? null : () => setState(() {
                _staff = !_staff;
                _error = null;
              }),
              child: Text(_staff ? 'دخول بمفتاح الأدمن' : 'دخول بحساب موظف'),
            ),
          ),
          if (_error != null) AuthError(_error!),
          const SizedBox(height: 20),
          SizedBox(
            height: 52,
            child: FilledButton(
              onPressed: _busy ? null : _submit,
              child: _busy
                  ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                  : const Text('دخول', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
            ),
          ),
        ],
      ),
    );
  }
}
