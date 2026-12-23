import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../api/api_client.dart';
import '../../state/session.dart';
import '../../theme.dart';
import '../../widgets/app_states.dart';
import '../../widgets/auth_shell.dart';

const _kinds = ['ملابس حريمي', 'ملابس رجالي', 'ملابس أطفال', 'أحذية', 'شنط وإكسسوار', 'عبايات وحجاب', 'تجميل', 'غير كده'];

/// A shop signs up by itself: name, shop name, phone, password. It opens right away but stays hidden from shoppers until Twist approves it.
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
  String _kind = '';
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
    super.dispose();
  }

  static const _taken = {
    'phone_taken': 'الرقم ده عليه محل قبل كده. سجّل دخول بدل ما تفتح محل جديد.',
    'name_taken': 'فيه محل بنفس الاسم ده. غيّر الاسم شوية.',
    'email_taken': 'الحساب ده موجود قبل كده. سجّل دخول.',
  };

  Future<void> _submit() async {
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
        'phone': _phone.text.trim(),
        'password': _password.text,
        if (_kind.isNotEmpty) 'kind': _kind,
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
      title: 'افتح محلك على تويست',
      subtitle: 'دقيقتين وتبقى جاهز. مجاناً، ومن غير بطاقة ائتمان',
      icon: LucideIcons.store,
      footer: 'محلك بيظهر للزباين بعد ما فريق تويست يراجعه (خلال ساعات)، وتقدر تجهّز منتجاتك من دلوقتي',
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
              decoration: InputDecoration(labelText: 'اسم المحل', prefixIcon: const Icon(LucideIcons.store, size: 19), errorText: _fieldErrors['store_name']),
              validator: (v) => (v == null || v.trim().length < 2) ? 'اكتب اسم المحل' : null,
            ),
            const SizedBox(height: 14),
            TextFormField(
              controller: _phone,
              keyboardType: TextInputType.phone,
              textInputAction: TextInputAction.next,
              maxLength: 11,
              autofillHints: const [AutofillHints.telephoneNumber],
              decoration: InputDecoration(
                labelText: 'رقم الموبايل (واتساب)',
                helperText: 'هتدخل بيه لوحة المحل',
                counterText: '',
                prefixIcon: const Icon(LucideIcons.phone, size: 19),
                errorText: _fieldErrors['phone'],
              ),
              validator: (v) => RegExp(r'^01[0125][0-9]{8}$').hasMatch((v ?? '').trim()) ? null : 'اكتب رقم موبايل مصري صحيح (11 رقم يبدأ بـ 01)',
            ),
            const SizedBox(height: 14),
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
              validator: (v) => (v == null || v.length < 8) ? 'كلمة السر لازم تكون 8 حروف على الأقل' : null,
              onFieldSubmitted: (_) => _submit(),
            ),
            const SizedBox(height: 16),
            const Text('بتبيع إيه؟ (اختياري)', style: TextStyle(fontWeight: FontWeight.w700)),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final k in _kinds)
                  ChoiceChip(
                    label: Text(k),
                    selected: _kind == k,
                    selectedColor: kOrange.withValues(alpha: 0.18),
                    onSelected: (_) => setState(() => _kind = _kind == k ? '' : k),
                  ),
              ],
            ),
            if (_error != null) AuthError(_error!),
            const SizedBox(height: 22),
            SizedBox(
              height: 52,
              child: FilledButton(
                onPressed: _busy ? null : _submit,
                child: _busy
                    ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                    : const Text('افتح محلي', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
