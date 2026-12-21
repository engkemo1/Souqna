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
    super.dispose();
  }

  String _message(Object e) {
    if (e is ApiException) {
      switch (e.code) {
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

  Future<void> _submit() async {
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
