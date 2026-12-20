import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../api/api_client.dart';
import '../../state/admin_session.dart';
import '../../theme.dart';
import '../../widgets/app_states.dart';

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
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Icon(Icons.admin_panel_settings_outlined, size: 56, color: kInk),
                  const SizedBox(height: 12),
                  const Text(
                    'Twist Admin',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 24, fontWeight: FontWeight.w800),
                  ),
                  const SizedBox(height: 28),
                  TextField(
                    controller: _key,
                    obscureText: true,
                    enableSuggestions: false,
                    autocorrect: false,
                    decoration: const InputDecoration(labelText: 'مفتاح الأدمن'),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _code,
                    keyboardType: TextInputType.number,
                    maxLength: 6,
                    onSubmitted: (_) => _busy ? null : _submit(),
                    decoration: const InputDecoration(
                      labelText: 'كود التأكيد (6 أرقام)',
                      counterText: '',
                    ),
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 12),
                    Text(_error!, style: const TextStyle(color: kSale)),
                  ],
                  const SizedBox(height: 20),
                  FilledButton(
                    onPressed: _busy ? null : _submit,
                    child: _busy
                        ? const SizedBox(
                            width: 22,
                            height: 22,
                            child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                          )
                        : const Text('دخول'),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
