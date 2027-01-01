import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/address.dart';
import '../theme.dart';
import '../util/egypt_areas.dart';
import '../widgets/app_chrome.dart';
import '../widgets/app_states.dart';
import '../widgets/area_suggestions.dart';
import '../widgets/empty_state.dart';
import '../widgets/request_form.dart' show phoneError;

const _maxAddresses = 5; // the server's limit

/// "عناويني": the signed-in shopper's delivery addresses, the same ones as on the website.
class AddressesScreen extends StatefulWidget {
  const AddressesScreen({super.key});

  @override
  State<AddressesScreen> createState() => _AddressesScreenState();
}

class _AddressesScreenState extends State<AddressesScreen> {
  List<BuyerAddress>? _items;
  String? _error;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final items = await context.read<Repository>().buyerAddresses();
      if (mounted) {
        setState(() {
          _items = items;
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    }
  }

  Future<void> _change(Future<List<BuyerAddress>> Function(Repository repo) action) async {
    if (_busy) return;
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = true);
    try {
      final items = await action(context.read<Repository>());
      if (mounted) setState(() => _items = items);
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _edit([BuyerAddress? address]) async {
    final items = await Navigator.of(context).push<List<BuyerAddress>>(
      MaterialPageRoute(builder: (_) => _AddressForm(address: address, first: _items?.isEmpty ?? true)),
    );
    if (items != null && mounted) setState(() => _items = items);
  }

  Future<void> _delete(BuyerAddress a) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('حذف العنوان'),
        content: Text('تحذف «${a.title}»؟'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('لا')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('احذفه')),
        ],
      ),
    );
    if (ok == true && mounted) await _change((repo) => repo.deleteBuyerAddress(a.id!));
  }

  @override
  Widget build(BuildContext context) {
    final items = _items;
    return Scaffold(
      appBar: brandAppBar(title: const Text('عناويني')),
      body: items == null
          ? (_error == null ? const LoadingView() : ErrorView(message: _error!, onRetry: _load))
          : items.isEmpty
              ? EmptyState(
                  icon: Icons.location_on_outlined,
                  title: 'لسه ما حفظتش عنوان',
                  body: 'احفظ عناوينك وهتتملّى لوحدها وقت الطلب.',
                  actionLabel: 'ضيف عنوان',
                  onAction: _edit,
                )
              : ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    for (final a in items) _tile(a),
                    if (items.length < _maxAddresses)
                      OutlinedButton.icon(onPressed: _busy ? null : _edit, icon: const Icon(Icons.add_rounded), label: const Text('عنوان جديد'))
                    else
                      const Text('وصلت لأقصى عدد عناوين (5).', textAlign: TextAlign.center, style: TextStyle(color: kMuted)),
                  ],
                ),
    );
  }

  Widget _tile(BuyerAddress a) {
    final person = [a.name, a.phone].where((s) => s.isNotEmpty).join(' · ');
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 6),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(child: Text(a.title, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 15.5))),
              if (a.isDefault) const Text('الافتراضي', style: TextStyle(color: kOk, fontWeight: FontWeight.w800, fontSize: 12.5)),
            ],
          ),
          const SizedBox(height: 4),
          Text([a.city, govName(a.governorate)].where((s) => s.isNotEmpty).join('، '), style: const TextStyle(color: kMuted)),
          Text(a.address),
          if (person.isNotEmpty) Text(person, style: const TextStyle(color: kMuted, fontSize: 12.5)),
          Wrap(
            children: [
              TextButton(onPressed: _busy ? null : () => _edit(a), child: const Text('تعديل')),
              if (!a.isDefault)
                TextButton(
                  onPressed: _busy ? null : () => _change((repo) => repo.saveBuyerAddress(a, makeDefault: true)),
                  child: const Text('خليه الافتراضي'),
                ),
              TextButton(
                style: TextButton.styleFrom(foregroundColor: kSale),
                onPressed: _busy ? null : () => _delete(a),
                child: const Text('حذف'),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

/// Add / edit one address. Pops with the refreshed list.
class _AddressForm extends StatefulWidget {
  const _AddressForm({this.address, required this.first});

  final BuyerAddress? address;

  /// The first address is always the default one.
  final bool first;

  @override
  State<_AddressForm> createState() => _AddressFormState();
}

class _AddressFormState extends State<_AddressForm> {
  final _form = GlobalKey<FormState>();
  late final _label = TextEditingController(text: widget.address?.label);
  late final _city = TextEditingController(text: widget.address?.city);
  late final _address = TextEditingController(text: widget.address?.address);
  late final _name = TextEditingController(text: widget.address?.name);
  late final _phone = TextEditingController(text: widget.address?.phone);
  late String _gov = govCodeOf(widget.address?.governorate ?? '') ?? 'Qalyubia';
  final _follower = GovFollower();
  late bool _default = widget.address?.isDefault ?? widget.first;
  List<Map<String, dynamic>> _areas = const [];
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    context.read<Repository>().deliveryAreas().then((a) {
      if (mounted) setState(() => _areas = a);
    }).catchError((_) {}); // suggestions are optional
  }

  @override
  void dispose() {
    for (final c in [_label, _city, _address, _name, _phone]) {
      c.dispose();
    }
    super.dispose();
  }

  void _follow(String city) {
    setState(() => _gov = _follower.follow(city, _gov, banhaZone: isBanhaVillage(_areas, city)));
  }

  Future<void> _save() async {
    setState(() => _error = null);
    if (!(_form.currentState?.validate() ?? false)) return;
    final city = _city.text.trim();
    final fit = govCodesOfArea(city);
    if (fit != null && !fit.contains(_gov)) {
      setState(() => _error = '«$city» تابعة لمحافظة ${fit.map(govName).join(' أو ')}. غيّر المحافظة أو المنطقة.');
      return;
    }
    setState(() => _busy = true);
    try {
      final items = await context.read<Repository>().saveBuyerAddress(
            BuyerAddress(
              id: widget.address?.id,
              label: _label.text.trim(),
              name: _name.text.trim(),
              phone: areaKey(_phone.text), // Arabic digits → 0-9
              governorate: _gov,
              city: city,
              address: _address.text.trim(),
              isDefault: _default,
            ),
          );
      if (mounted) Navigator.of(context).pop(items);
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
    const gap = SizedBox(height: 12);
    return Scaffold(
      appBar: brandAppBar(title: Text(widget.address == null ? 'عنوان جديد' : 'تعديل العنوان')),
      body: Form(
        key: _form,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Wrap(
              spacing: 8,
              children: [
                for (final l in const ['البيت', 'الشغل'])
                  ChoiceChip(label: Text(l), selected: _label.text == l, onSelected: (_) => setState(() => _label.text = l)),
              ],
            ),
            const SizedBox(height: 8),
            TextFormField(
              controller: _label,
              maxLength: 30,
              decoration: const InputDecoration(labelText: 'اسم العنوان (اختياري)', counterText: ''),
              onChanged: (_) => setState(() {}),
            ),
            gap,
            DropdownButtonFormField<String>(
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
            gap,
            TextFormField(
              controller: _city,
              maxLength: 60,
              decoration: const InputDecoration(labelText: 'المنطقة / المدينة', counterText: ''),
              validator: (v) => (v ?? '').trim().length < 2 ? 'اكتب منطقتك' : null,
              onChanged: _follow,
            ),
            const SizedBox(height: 8),
            AreaSuggestions(
              typed: _city.text,
              governorate: _gov,
              areas: _areas,
              onPick: (name, gov) {
                _city.value = TextEditingValue(text: name, selection: TextSelection.collapsed(offset: name.length));
                if (gov != null) {
                  _gov = gov;
                  _follower.reset();
                }
                _follow(name);
              },
            ),
            TextFormField(
              controller: _address,
              minLines: 2,
              maxLines: 3,
              maxLength: 300,
              decoration: const InputDecoration(labelText: 'العنوان بالتفصيل', hintText: 'الشارع ورقم العمارة والدور وأقرب علامة مميزة', counterText: ''),
              validator: (v) => (v ?? '').trim().length < 6 ? 'اكتب العنوان بالتفصيل (6 حروف على الأقل)' : null,
            ),
            gap,
            TextFormField(
              controller: _name,
              maxLength: 60,
              decoration: const InputDecoration(labelText: 'اسم المستلم (اختياري)', counterText: ''),
            ),
            gap,
            TextFormField(
              controller: _phone,
              keyboardType: TextInputType.phone,
              textDirection: TextDirection.ltr,
              decoration: const InputDecoration(labelText: 'موبايل المستلم (اختياري)', hintText: '01XXXXXXXXX'),
              validator: (v) => (v ?? '').trim().isEmpty ? null : phoneError(areaKey(v!)),
            ),
            // The server always keeps one default address, so the current default cannot be switched off here.
            if (!widget.first && !(widget.address?.isDefault ?? false))
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('خليه العنوان الافتراضي'),
                value: _default,
                onChanged: (v) => setState(() => _default = v),
              ),
            if (_error != null) ...[
              gap,
              Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700)),
            ],
            const SizedBox(height: 18),
            FilledButton(onPressed: _busy ? null : _save, child: Text(_busy ? 'بيتحفظ…' : 'احفظ العنوان')),
          ],
        ),
      ),
    );
  }
}
