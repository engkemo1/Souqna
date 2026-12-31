import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../api/api_client.dart';
import '../../state/session.dart';
import '../../theme.dart';
import '../../util/phone.dart';
import '../../widgets/app_states.dart';
import '../../widgets/auth_shell.dart';

/// A shop asks to join: four boxes, and the request is with the team. The rest (what it sells, where, its page) is asked right after, in three
/// small steps on the waiting screen, so somebody who stops half way has still sent a request we can call about.
class OwnerRegisterScreen extends StatefulWidget {
  const OwnerRegisterScreen({super.key});

  @override
  State<OwnerRegisterScreen> createState() => _OwnerRegisterScreenState();
}

class _OwnerRegisterScreenState extends State<OwnerRegisterScreen> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _store = TextEditingController();
  final _phone = TextEditingController();
  final _password = TextEditingController();
  final _email = TextEditingController();
  bool _byEmail = false;
  bool _busy = false;
  bool _hide = true;
  String? _error;
  Map<String, String> _fieldErrors = {};

  @override
  void dispose() {
    _name.dispose();
    _store.dispose();
    _phone.dispose();
    _password.dispose();
    _email.dispose();
    super.dispose();
  }

  static const _taken = {
    'phone_taken': 'الرقم ده عليه محل قبل كده. سجّل دخول بدل ما تفتح محل جديد.',
    'name_taken': 'فيه محل بنفس الاسم ده. غيّر الاسم شوية.',
    'email_taken': 'الحساب ده موجود قبل كده. سجّل دخول.',
  };

  Future<void> _submit() async {
    if (_busy) return;
    setState(() => _fieldErrors = {});
    if (!(_form.currentState?.validate() ?? false)) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await context.read<SessionState>().register({
        'name': _name.text.trim(),
        'store_name': _store.text.trim(),
        'phone': cleanPhone(_phone.text),
        'password': _password.text,
        if (_byEmail) 'email': _email.text.trim(),
      });
      // The owner app's root switches to the shop area by itself; close this screen so it shows.
      if (mounted) Navigator.of(context).pop();
    } catch (e) {
      if (!mounted) return;
      final fields = e is ApiException ? e.fields : null;
      if (fields != null && fields.isNotEmpty) {
        setState(() => _fieldErrors = fields.map((k, v) => MapEntry(k, _taken[v.toString()] ?? 'راجع البيانات دي')));
      } else {
        setState(() => _error = errorText(e));
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return AuthShell(
      title: 'سجّل محلك على تويست',
      subtitle: '4 خانات بس وطلبك يوصلنا. مجانًا، ومن غير بطاقة بنكية',
      icon: LucideIcons.store,
      footer: 'فريق تويست بيراجع الطلب خلال ساعات، وأول ما نوافق تقدر تضيف منتجاتك',
      child: Form(
        key: _form,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            TextFormField(
              controller: _name,
              textInputAction: TextInputAction.next,
              autofillHints: const [AutofillHints.name],
              decoration: const InputDecoration(labelText: 'اسمك', prefixIcon: Icon(LucideIcons.user, size: 19)),
              validator: (v) => (v == null || v.trim().length < 2) ? 'اكتب اسمك' : null,
            ),
            const SizedBox(height: 14),
            TextFormField(
              controller: _store,
              textInputAction: TextInputAction.next,
              decoration: InputDecoration(labelText: 'اسم المحل', helperText: 'زي ما الزباين تعرفه', prefixIcon: const Icon(LucideIcons.store, size: 19), errorText: _fieldErrors['store_name']),
              validator: (v) => (v == null || v.trim().length < 2) ? 'اكتب اسم المحل' : null,
            ),
            const SizedBox(height: 14),
            TextFormField(
              controller: _phone,
              keyboardType: TextInputType.phone,
              textInputAction: TextInputAction.next,
              autofillHints: const [AutofillHints.telephoneNumber],
              decoration: InputDecoration(
                labelText: 'رقم الموبايل (واتساب)',
                helperText: _byEmail ? 'هنكلمك عليه لو احتجنا حاجة' : 'هتدخل بيه لوحة المحل، وعليه هنكلمك',
                prefixIcon: const Icon(LucideIcons.phone, size: 19),
                errorText: _fieldErrors['phone'],
              ),
              validator: (v) => isEgMobile(v ?? '') ? null : 'اكتب رقم موبايل مصري صحيح (11 رقم يبدأ بـ 01)',
            ),
            const SizedBox(height: 14),
            if (_byEmail) ...[
              TextFormField(
                controller: _email,
                keyboardType: TextInputType.emailAddress,
                textDirection: TextDirection.ltr,
                autocorrect: false,
                textInputAction: TextInputAction.next,
                autofillHints: const [AutofillHints.email],
                decoration: InputDecoration(labelText: 'الإيميل', helperText: 'هتدخل بيه لوحة المحل بدل الرقم', prefixIcon: const Icon(LucideIcons.mail, size: 19), errorText: _fieldErrors['email']),
                validator: (v) => RegExp(r'^\S+@\S+\.\S+$').hasMatch((v ?? '').trim()) ? null : 'اكتب الإيميل صح',
              ),
              const SizedBox(height: 14),
            ],
            TextFormField(
              controller: _password,
              obscureText: _hide,
              autofillHints: const [AutofillHints.newPassword],
              decoration: InputDecoration(
                labelText: 'كلمة السر',
                helperText: '8 حروف على الأقل',
                prefixIcon: const Icon(LucideIcons.lock, size: 19),
                suffixIcon: IconButton(
                  tooltip: _hide ? 'اظهر' : 'اخفي',
                  icon: Icon(_hide ? LucideIcons.eye : LucideIcons.eyeOff, size: 19),
                  onPressed: () => setState(() => _hide = !_hide),
                ),
              ),
              validator: (v) => (v == null || v.trim().length < 8) ? 'كلمة السر لازم تكون 8 حروف على الأقل' : null,
              onFieldSubmitted: (_) => _submit(),
            ),
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: TextButton(
                onPressed: _busy ? null : () => setState(() => _byEmail = !_byEmail),
                child: Text(_byEmail ? 'أدخل برقم الموبايل أسهل' : 'عايز تدخل بإيميل بدل الرقم؟'),
              ),
            ),
            if (_fieldErrors.containsKey('phone') || _fieldErrors.containsKey('email')) OutlinedButton(onPressed: _busy ? null : () => Navigator.of(context).pop(), child: const Text('عندك حساب قبل كده. ادخل منه')),
            if (_error != null) AuthError(_error!),
            const SizedBox(height: 22),
            SizedBox(
              height: 52,
              child: FilledButton(
                onPressed: _busy ? null : _submit,
                child: _busy
                    ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                    : const Text('ابعت طلب الانضمام', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
