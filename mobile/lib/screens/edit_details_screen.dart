import 'package:flutter/material.dart';
import '../widgets/app_chrome.dart';
import 'package:provider/provider.dart';

import '../state/saved.dart';
import '../util/egypt_areas.dart';
import '../widgets/request_form.dart';

/// The delivery details kept on this phone, so checkout and the request forms are pre-filled.
class EditDetailsScreen extends StatefulWidget {
  const EditDetailsScreen({super.key});

  @override
  State<EditDetailsScreen> createState() => _EditDetailsScreenState();
}

class _EditDetailsScreenState extends State<EditDetailsScreen> {
  final _formKey = GlobalKey<FormState>();
  late final CustomerDetails _saved = context.read<SavedState>().customer ?? const CustomerDetails();
  late final _name = TextEditingController(text: _saved.name);
  late final _phone = TextEditingController(text: _saved.phone);
  late String _gov = govCodeOf(_saved.governorate) ?? 'Qalyubia';
  final _follower = GovFollower();
  late final _city = TextEditingController(text: _saved.city);
  late final _address = TextEditingController(text: _saved.address);

  @override
  void dispose() {
    for (final c in [_name, _phone, _city, _address]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    await context.read<SavedState>().saveCustomer(CustomerDetails(
          name: _name.text.trim(),
          phone: _phone.text.trim(),
          governorate: _gov,
          city: _city.text.trim(),
          address: _address.text.trim(),
        ));
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('اتحفظت بياناتك')));
    Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: brandAppBar(title: const Text('بياناتي')),
      body: Form(
        key: _formKey,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            const Text(
              'بنحفظ بياناتك على الموبايل ده بس، عشان ما تكتبهاش تاني في كل طلب.',
              style: TextStyle(height: 1.6),
            ),
            const SizedBox(height: 16),
            TextFormField(
              controller: _name,
              decoration: const InputDecoration(labelText: 'الاسم'),
              validator: (v) => (v ?? '').trim().length < 2 ? 'اكتب اسمك' : null,
            ),
            const SizedBox(height: 12),
            TextFormField(
              controller: _phone,
              keyboardType: TextInputType.phone,
              textDirection: TextDirection.ltr,
              decoration: const InputDecoration(labelText: 'رقم الموبايل', hintText: '01XXXXXXXXX'),
              validator: phoneError,
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: DropdownButtonFormField<String>(
                    initialValue: _gov,
                    isExpanded: true,
                    decoration: const InputDecoration(labelText: 'المحافظة'),
                    items: [for (final g in kGovernorates) DropdownMenuItem(value: g.$1, child: Text(g.$2))],
                    onChanged: (v) {
                      if (v == null) return;
                      _follower.reset();
                      setState(() => _gov = v);
                    },
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: TextFormField(
                    controller: _city,
                    decoration: const InputDecoration(labelText: 'المدينة'),
                    onChanged: (v) {
                      final next = _follower.follow(v, _gov);
                      if (next != _gov) setState(() => _gov = next);
                    },
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            TextFormField(
              controller: _address,
              minLines: 2,
              maxLines: 3,
              decoration: const InputDecoration(labelText: 'العنوان بالتفصيل'),
            ),
            const SizedBox(height: 20),
            FilledButton(onPressed: _save, child: const Text('حفظ')),
          ],
        ),
      ),
    );
  }
}
