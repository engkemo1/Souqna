import 'package:flutter/material.dart';
import '../widgets/app_chrome.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../state/saved.dart';
import '../theme.dart';
import '../widgets/app_states.dart';
import '../widgets/request_form.dart';
import 'track_screen.dart';

/// «تتبّع طلبي»: find an order placed elsewhere (or on another phone) with its number and the phone used.
class TrackLookupScreen extends StatefulWidget {
  const TrackLookupScreen({super.key});

  @override
  State<TrackLookupScreen> createState() => _TrackLookupScreenState();
}

class _TrackLookupScreenState extends State<TrackLookupScreen> {
  final _formKey = GlobalKey<FormState>();
  final _number = TextEditingController();
  final _phone = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _phone.text = context.read<SavedState>().customer?.phone ?? '';
  }

  @override
  void dispose() {
    _number.dispose();
    _phone.dispose();
    super.dispose();
  }

  Future<void> _find() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final token = await context.read<Repository>().lookupOrderToken(_number.text.trim(), _phone.text.trim());
      if (!mounted) return;
      setState(() => _busy = false);
      await Navigator.of(context).push(MaterialPageRoute(builder: (_) => TrackScreen(token: token)));
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = errorText(e);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: brandAppBar(title: const Text('تتبّع طلبي')),
      body: Form(
        key: _formKey,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            const Icon(Icons.local_shipping_outlined, size: 56, color: kOrange),
            const SizedBox(height: 10),
            const Text(
              'اعرف طلبك وصل فين',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: kNavy),
            ),
            const SizedBox(height: 6),
            const Text(
              'اكتب رقم الطلب ورقم الموبايل اللي طلبت بيه.',
              textAlign: TextAlign.center,
              style: TextStyle(color: kMuted),
            ),
            const SizedBox(height: 18),
            TextFormField(
              controller: _number,
              textDirection: TextDirection.ltr,
              textCapitalization: TextCapitalization.characters,
              decoration: const InputDecoration(labelText: 'رقم الطلب'),
              validator: (v) => (v ?? '').trim().length < 3 ? 'اكتب رقم الطلب' : null,
            ),
            const SizedBox(height: 12),
            TextFormField(
              controller: _phone,
              keyboardType: TextInputType.phone,
              textDirection: TextDirection.ltr,
              decoration: const InputDecoration(labelText: 'رقم الموبايل', hintText: '01XXXXXXXXX'),
              validator: phoneError,
            ),
            if (_error != null) ...[
              const SizedBox(height: 12),
              Text(_error!, style: const TextStyle(color: kSale)),
            ],
            const SizedBox(height: 18),
            FilledButton(
              onPressed: _busy ? null : _find,
              child: _busy
                  ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white))
                  : const Text('تتبّع'),
            ),
          ],
        ),
      ),
    );
  }
}
