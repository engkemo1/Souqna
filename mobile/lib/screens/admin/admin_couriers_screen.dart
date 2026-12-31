import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

String _t(Object? v) => v == null ? '' : v.toString();

/// Delivery couriers: add, edit, call and remove.
class AdminCouriersManageScreen extends StatefulWidget {
  const AdminCouriersManageScreen({super.key});

  @override
  State<AdminCouriersManageScreen> createState() => _AdminCouriersManageScreenState();
}

class _AdminCouriersManageScreenState extends State<AdminCouriersManageScreen> {
  late Future<List<Map<String, dynamic>>> _future = _load();
  String _q = '';

  Future<List<Map<String, dynamic>>> _load() => context.read<AdminRepository>().deliveryPeople();

  Future<void> _refresh() async {
    final next = _load();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  Future<void> _edit([Map<String, dynamic>? c]) async {
    final done = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      backgroundColor: Colors.white,
      builder: (_) => _CourierForm(courier: c),
    );
    if (done == true) _refresh();
  }

  Future<void> _delete(Map<String, dynamic> c) async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('مسح ${_t(c['name'])}؟'),
        content: const Text('هيتشال من قايمة المناديب. مش هينفع ترجّعه، لكن ممكن تضيفه من الأول.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('لا')),
          FilledButton(style: FilledButton.styleFrom(backgroundColor: kSale), onPressed: () => Navigator.pop(ctx, true), child: const Text('امسح')),
        ],
      ),
    );
    if (yes != true || !mounted) return;
    try {
      await context.read<AdminRepository>().deleteCourier((c['id'] as num).toInt());
      if (mounted) _refresh();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: navyAppBar(title: 'المناديب', subtitle: 'مناديب التوصيل'),
      floatingActionButton: FloatingActionButton.extended(onPressed: _edit, backgroundColor: kOrange, foregroundColor: Colors.white, icon: const Icon(Icons.add), label: const Text('مندوب جديد')),
      body: FutureBuilder<List<Map<String, dynamic>>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
          final all = snap.requireData;
          final needle = _q.trim();
          final items = needle.isEmpty ? all : all.where((c) => _t(c['name']).contains(needle) || _t(c['phone']).contains(needle)).toList();
          return RefreshIndicator(
            onRefresh: _refresh,
            child: all.isEmpty
                ? scrollableState(context, const EmptyView(message: 'مفيش مناديب. اضغط «مندوب جديد».'))
                : ListView.builder(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.fromLTRB(12, 12, 12, 90),
                    itemCount: items.length + (all.length >= 5 ? 1 : 0),
                    itemBuilder: (context, i) {
                      if (all.length >= 5) {
                        if (i == 0) {
                          return Padding(
                            padding: const EdgeInsets.only(bottom: 10),
                            child: TextField(onChanged: (v) => setState(() => _q = v), decoration: const InputDecoration(hintText: 'دوّر بالاسم أو الموبايل', prefixIcon: Icon(Icons.search, color: kMuted))),
                          );
                        }
                        i -= 1;
                      }
                      final c = items[i];
                      return Container(
                        margin: const EdgeInsets.only(bottom: 10),
                        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
                        child: ListTile(
                          onTap: () => _edit(c),
                          leading: const CircleAvatar(backgroundColor: kNavy, child: Icon(Icons.two_wheeler_outlined, color: Colors.white)),
                          title: Text(_t(c['name']), style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                          subtitle: Text(_t(c['phone']), textDirection: TextDirection.ltr, style: const TextStyle(color: kMuted)),
                          trailing: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              IconButton(onPressed: () => openAppLink(context, 'tel:${_t(c['phone'])}', external: true), icon: const Icon(Icons.phone_outlined, color: kNavy)),
                              IconButton(onPressed: () => _delete(c), icon: const Icon(Icons.delete_outline_rounded, color: kSale)),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
          );
        },
      ),
    );
  }
}

class _CourierForm extends StatefulWidget {
  const _CourierForm({this.courier});

  final Map<String, dynamic>? courier;

  @override
  State<_CourierForm> createState() => _CourierFormState();
}

class _CourierFormState extends State<_CourierForm> {
  final _form = GlobalKey<FormState>();
  late final _name = TextEditingController(text: _t(widget.courier?['name']));
  late final _phone = TextEditingController(text: _t(widget.courier?['phone']));
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    _phone.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await context.read<AdminRepository>().saveCourier(
            id: widget.courier == null ? null : (widget.courier!['id'] as num).toInt(),
            name: _name.text.trim(),
            phone: _phone.text.trim(),
          );
      if (!mounted) return;
      Navigator.pop(context, true);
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
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 0, 20, 20 + MediaQuery.of(context).viewInsets.bottom),
      child: Form(
        key: _form,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(widget.courier == null ? 'مندوب جديد' : 'تعديل المندوب', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: kNavy)),
            const SizedBox(height: 14),
            TextFormField(controller: _name, decoration: const InputDecoration(labelText: 'الاسم'), validator: (v) => (v ?? '').trim().length < 2 ? 'اكتب الاسم' : null),
            const SizedBox(height: 12),
            TextFormField(
              controller: _phone,
              keyboardType: TextInputType.phone,
              textDirection: TextDirection.ltr,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
              decoration: const InputDecoration(labelText: 'الموبايل', hintText: '01XXXXXXXXX'),
              validator: (v) => RegExp(r'^01[0125][0-9]{8}$').hasMatch((v ?? '').trim()) ? null : 'اكتب رقم موبايل مصري صحيح',
            ),
            if (_error != null) Padding(padding: const EdgeInsets.only(top: 10), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700))),
            const SizedBox(height: 14),
            FilledButton(
              style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)),
              onPressed: _busy ? null : _save,
              child: _busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white)) : const Text('حفظ', style: TextStyle(fontWeight: FontWeight.w900)),
            ),
          ],
        ),
      ),
    );
  }
}
