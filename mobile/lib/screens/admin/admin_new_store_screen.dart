import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

String _t(Object? v) => v == null ? '' : v.toString();

/// Opens a new store: owner account, contact numbers and the sections it sells in. Shows the login details to hand over.
class AdminNewStoreScreen extends StatefulWidget {
  const AdminNewStoreScreen({super.key});

  @override
  State<AdminNewStoreScreen> createState() => _AdminNewStoreScreenState();
}

class _AdminNewStoreScreenState extends State<AdminNewStoreScreen> {
  late Future<List<Map<String, dynamic>>> _depts = context.read<AdminRepository>().departments();
  final _form = GlobalKey<FormState>();
  final _store = TextEditingController();
  final _owner = TextEditingController();
  final _email = TextEditingController();
  final _phone = TextEditingController();
  final _wa = TextEditingController();
  final _address = TextEditingController();
  final _picked = <String>{};
  bool _showDeptError = false;
  bool _busy = false;
  String? _error;
  Map<String, String> _fieldErrors = {};

  @override
  void dispose() {
    for (final c in [_store, _owner, _email, _phone, _wa, _address]) {
      c.dispose();
    }
    super.dispose();
  }

  String? _phoneRule(String? v, {bool optional = false}) {
    final t = (v ?? '').trim();
    if (t.isEmpty && optional) return null;
    return RegExp(r'^01[0125][0-9]{8}$').hasMatch(t) ? null : 'اكتب رقم موبايل مصري صحيح';
  }

  Future<void> _create() async {
    setState(() => _showDeptError = _picked.isEmpty);
    if (!_form.currentState!.validate() || _picked.isEmpty) return;
    setState(() {
      _busy = true;
      _error = null;
      _fieldErrors = {};
    });
    try {
      final c = await context.read<AdminRepository>().createStore({
        'store_name': _store.text.trim(),
        'owner_name': _owner.text.trim(),
        'email': _email.text.trim(),
        'phone': _phone.text.trim(),
        if (_wa.text.trim().isNotEmpty) 'whatsapp': _wa.text.trim(),
        if (_address.text.trim().isNotEmpty) 'address': _address.text.trim(),
        'departments': _picked.toList(),
      });
      if (!mounted) return;
      await _showCredentials(c);
      if (mounted) Navigator.pop(context);
    } catch (e) {
      if (!mounted) return;
      var msg = errorText(e);
      if (e is Exception && '$e'.contains('validation')) msg = 'راجع البيانات.';
      setState(() {
        _busy = false;
        _error = msg;
      });
    }
  }

  Future<void> _showCredentials(Map<String, dynamic> c) async {
    final body = 'أهلاً بيك على Twist 👋\nالإيميل: ${_t(c['email'])}\nكلمة المرور: ${_t(c['password'])}\nرابط الدخول: ${_t(c['loginUrl'])}\nرابط محلك: ${_t(c['storeUrl'])}';
    final phone = _phone.text.trim();
    await showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (ctx) => AlertDialog(
        title: const Text('المحل اتفتح ✅'),
        content: SingleChildScrollView(child: SelectableText('$body\n\n(كلمة المرور بتظهر مرة واحدة بس، انسخها أو ابعتها دلوقتي)', textDirection: TextDirection.ltr, style: const TextStyle(height: 1.6))),
        actions: [
          TextButton(
            onPressed: () {
              Clipboard.setData(ClipboardData(text: body));
              ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('اتنسخت')));
            },
            child: const Text('نسخ'),
          ),
          TextButton(onPressed: () => openAppLink(context, 'https://wa.me/2$phone?text=${Uri.encodeComponent(body)}', external: true), child: const Text('ابعت واتساب')),
          FilledButton(onPressed: () => Navigator.pop(ctx), child: const Text('تمام')),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: navyAppBar(title: 'محل جديد', subtitle: 'فتح حساب'),
      body: Form(
        key: _form,
        autovalidateMode: AutovalidateMode.onUserInteraction,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 40),
          keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
          children: [
            TextFormField(controller: _store, decoration: InputDecoration(labelText: 'اسم المحل', errorText: _fieldErrors['store_name']), validator: (v) => (v ?? '').trim().length < 2 ? 'اكتب اسم المحل' : null),
            const SizedBox(height: 12),
            TextFormField(controller: _owner, decoration: const InputDecoration(labelText: 'اسم صاحب المحل'), validator: (v) => (v ?? '').trim().length < 2 ? 'اكتب الاسم' : null),
            const SizedBox(height: 12),
            TextFormField(
              controller: _email,
              keyboardType: TextInputType.emailAddress,
              textDirection: TextDirection.ltr,
              decoration: const InputDecoration(labelText: 'الإيميل (للدخول)'),
              validator: (v) => RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch((v ?? '').trim()) ? null : 'اكتب إيميل صحيح',
            ),
            const SizedBox(height: 12),
            TextFormField(
              controller: _phone,
              keyboardType: TextInputType.phone,
              textDirection: TextDirection.ltr,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
              decoration: const InputDecoration(labelText: 'موبايل المحل', hintText: '01XXXXXXXXX'),
              validator: _phoneRule,
            ),
            const SizedBox(height: 12),
            TextFormField(
              controller: _wa,
              keyboardType: TextInputType.phone,
              textDirection: TextDirection.ltr,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
              decoration: const InputDecoration(labelText: 'واتساب (اختياري، لو مختلف)'),
              validator: (v) => _phoneRule(v, optional: true),
            ),
            const SizedBox(height: 12),
            TextFormField(controller: _address, decoration: const InputDecoration(labelText: 'العنوان (اختياري)')),
            const SizedBox(height: 18),
            Row(children: [
              const Text('الأقسام اللي بيبيع فيها', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
              if (_showDeptError && _picked.isEmpty) const Text('  اختار قسم واحد على الأقل', style: TextStyle(color: kSale, fontSize: 12.5, fontWeight: FontWeight.w700)),
            ]),
            const SizedBox(height: 8),
            FutureBuilder<List<Map<String, dynamic>>>(
              future: _depts,
              builder: (context, snap) {
                if (snap.connectionState != ConnectionState.done) return const Padding(padding: EdgeInsets.all(12), child: Center(child: CircularProgressIndicator(strokeWidth: 2.5)));
                if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: () => setState(() { _depts = context.read<AdminRepository>().departments(); }));
                final list = snap.requireData.where((d) => d['active'] != 0 && d['active'] != false && _t(d['slug']).isNotEmpty).toList();
                return Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (final d in list)
                      FilterChip(
                        label: Text(_t(d['name_ar'] ?? d['name'] ?? d['slug'])),
                        selected: _picked.contains(_t(d['slug'])),
                        onSelected: (v) => setState(() => v ? _picked.add(_t(d['slug'])) : _picked.remove(_t(d['slug']))),
                      ),
                  ],
                );
              },
            ),
            if (_error != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700))),
            const SizedBox(height: 18),
            FilledButton(
              style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
              onPressed: _busy ? null : _create,
              child: _busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white)) : const Text('افتح المحل', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
            ),
          ],
        ),
      ),
    );
  }
}
