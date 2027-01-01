import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../api/api_client.dart';
import '../../state/session.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import 'owner_forgot_screen.dart';

/// Changes the owner password. When [forced] (first sign-in with a temporary password),
/// the owner cannot leave without changing it, but can still sign out.
class ChangePasswordScreen extends StatefulWidget {
  const ChangePasswordScreen({super.key, this.forced = false});

  final bool forced;

  @override
  State<ChangePasswordScreen> createState() => _ChangePasswordScreenState();
}

class _ChangePasswordScreenState extends State<ChangePasswordScreen> {
  final _form = GlobalKey<FormState>();
  final _current = TextEditingController();
  final _next = TextEditingController();
  final _confirm = TextEditingController();
  bool _busy = false;
  bool _hide = true;
  String? _error;

  @override
  void dispose() {
    _current.dispose();
    _next.dispose();
    _confirm.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!(_form.currentState?.validate() ?? false)) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await context.read<SessionState>().changePassword(_current.text, _next.text);
      if (!mounted) return;
      if (!widget.forced) {
        Navigator.of(context).pop();
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('اتغيّر الباسورد')),
        );
      }
    } catch (e) {
      if (!mounted) return;
      final fields = e is ApiException ? e.fields : null;
      setState(() => _error = fields?['current'] != null
          ? 'الباسورد الحالي غلط.'
          : fields?['password'] == 'password_same'
              ? 'الباسورد الجديد هو نفس القديم. اختار واحد تاني.'
              : errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _everywhere() async {
    final session = context.read<SessionState>();
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('تخرج من كل الأجهزة؟'),
        content: const Text('كل موبايل أو كمبيوتر فاتح حسابك هيخرج، وده كمان. هتدخل تاني بنفس الباسورد.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('إلغاء')),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 44), backgroundColor: kSale), onPressed: () => Navigator.pop(d, true), child: const Text('اخرج من الكل')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await session.logoutEverywhere();
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: !widget.forced,
      child: Scaffold(
        appBar: navyAppBar(
          title: 'تغيير الباسورد',
          actions: widget.forced
              ? [
                  TextButton(
                    onPressed: () => context.read<SessionState>().logout(),
                    child: const Text('خروج', style: TextStyle(color: Colors.white)),
                  ),
                ]
              : const [],
        ),
        body: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Form(
            key: _form,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (widget.forced)
                  const Padding(
                    padding: EdgeInsets.only(bottom: 16),
                    child: Text(
                      'لازم تغيّر الباسورد المؤقت قبل ما تكمل.',
                      style: TextStyle(color: kMuted),
                    ),
                  ),
                TextFormField(
                  controller: _current,
                  obscureText: _hide,
                  autofillHints: const [AutofillHints.password],
                  textInputAction: TextInputAction.next,
                  decoration: InputDecoration(
                    labelText: widget.forced ? 'الباسورد المؤقت اللي وصلك' : 'الباسورد الحالي',
                    suffixIcon: IconButton(
                      tooltip: _hide ? 'اظهر' : 'اخفي',
                      icon: Icon(_hide ? Icons.visibility_outlined : Icons.visibility_off_outlined, size: 20),
                      onPressed: () => setState(() => _hide = !_hide),
                    ),
                  ),
                  validator: (v) => (v == null || v.isEmpty) ? 'اكتب الباسورد الحالي' : null,
                ),
                const SizedBox(height: 14),
                TextFormField(
                  controller: _next,
                  obscureText: _hide,
                  autofillHints: const [AutofillHints.newPassword],
                  textInputAction: TextInputAction.next,
                  decoration: const InputDecoration(labelText: 'الباسورد الجديد (8 حروف على الأقل)'),
                  validator: (v) => (v == null || v.trim().length < 8) ? '8 حروف على الأقل' : null,
                ),
                const SizedBox(height: 14),
                TextFormField(
                  controller: _confirm,
                  obscureText: _hide,
                  textInputAction: TextInputAction.done,
                  onFieldSubmitted: (_) => _submit(),
                  decoration: const InputDecoration(labelText: 'أكّد الباسورد الجديد'),
                  validator: (v) => v?.trim() != _next.text.trim() ? 'الباسوردين مش متطابقين' : null,
                ),
                if (_error != null) ...[
                  const SizedBox(height: 14),
                  Text(_error!, style: const TextStyle(color: kSale)),
                ],
                const SizedBox(height: 24),
                FilledButton(
                  onPressed: _busy ? null : _submit,
                  child: _busy
                      ? const SizedBox(
                          width: 22,
                          height: 22,
                          child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                        )
                      : const Text('حفظ'),
                ),
                if (!widget.forced) ...[
                  if (context.read<SessionState>().staffPerm == null)
                    TextButton(
                      onPressed: _busy ? null : () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => OwnerForgotScreen(login: context.read<SessionState>().user?.email ?? ''))),
                      child: const Text('مش فاكر الحالي؟ هات كود على واتساب'),
                    ),
                  const SizedBox(height: 28),
                  const Text('موبايلك ضاع أو دخلت من جهاز مش بتاعك؟', textAlign: TextAlign.center, style: TextStyle(color: kMuted)),
                  const SizedBox(height: 8),
                  OutlinedButton(
                    style: OutlinedButton.styleFrom(foregroundColor: kSale, minimumSize: const Size.fromHeight(48)),
                    onPressed: _busy ? null : _everywhere,
                    child: const Text('اخرج من كل الأجهزة'),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}
