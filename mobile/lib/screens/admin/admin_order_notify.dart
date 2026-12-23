import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../widgets/app_states.dart';

Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List<Map<String, dynamic>> _l(Object? v) => v is List ? v.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : [];
String _t(Object? v) => v == null ? '' : v.toString();

/// Orders and deliveries: one button that sends an alert about THIS order to the customer, the shop, or both.
class AdminOrderNotify extends StatelessWidget {
  const AdminOrderNotify({super.key, required this.orderId, required this.number});

  final int orderId;
  final String number;

  @override
  Widget build(BuildContext context) {
    return OutlinedButton.icon(
      onPressed: () => showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        showDragHandle: true,
        builder: (_) => Padding(padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom), child: _Sheet(orderId: orderId, number: number, repo: context.read<AdminRepository>())),
      ),
      icon: const Icon(Icons.notifications_active_outlined),
      label: const Text('ابعت إشعار عن الطلب'),
    );
  }
}

class _Sheet extends StatefulWidget {
  const _Sheet({required this.orderId, required this.number, required this.repo});

  final int orderId;
  final String number;
  final AdminRepository repo;

  @override
  State<_Sheet> createState() => _SheetState();
}

class _SheetState extends State<_Sheet> {
  Map<String, dynamic> _tpl = {};
  String _to = 'customer';
  final _title = TextEditingController();
  final _body = TextEditingController();
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    widget.repo.adminCall('GET', '/notify/templates').then((j) {
      if (mounted) setState(() => _tpl = _m(j));
    }).catchError((_) {});
  }

  @override
  void dispose() {
    _title.dispose();
    _body.dispose();
    super.dispose();
  }

  String _fill(String s) => s.replaceAll('{number}', widget.number);

  Future<void> _send() async {
    setState(() => _busy = true);
    try {
      await widget.repo.adminCall('POST', '/orders/${widget.orderId}/notify', body: {'to': _to, 'title': _title.text.trim(), 'body': _body.text.trim()});
      if (!mounted) return;
      Navigator.pop(context);
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(_to == 'customer' ? 'اتبعت للعميل' : _to == 'store' ? 'اتبعت للمحل' : 'اتبعت للعميل والمحل')));
    } catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final list = _l(_to == 'store' ? _tpl['orderStore'] : _tpl['orderCustomer']);
    final can = _title.text.trim().length >= 2 && _body.text.trim().length >= 2 && !_busy;
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 20),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text('إشعار عن طلب ${widget.number}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kNavy)),
        const SizedBox(height: 10),
        Wrap(spacing: 8, children: [
          for (final e in const {'customer': 'للعميل', 'store': 'للمحل', 'both': 'للاتنين'}.entries)
            ChoiceChip(label: Text(e.value), selected: _to == e.key, onSelected: (_) => setState(() => _to = e.key)),
        ]),
        const SizedBox(height: 8),
        Wrap(spacing: 8, runSpacing: 4, children: [
          for (final t in list)
            ActionChip(
              label: Text('${_t(t['icon'])} ${_t(t['name'])}'),
              onPressed: () => setState(() {
                _title.text = _fill(_t(t['title']));
                _body.text = _fill(_t(t['body']));
              }),
            ),
        ]),
        const SizedBox(height: 8),
        TextField(controller: _title, maxLength: 80, decoration: const InputDecoration(labelText: 'العنوان', isDense: true), onChanged: (_) => setState(() {})),
        TextField(controller: _body, maxLength: 240, maxLines: 3, decoration: const InputDecoration(labelText: 'الرسالة', isDense: true), onChanged: (_) => setState(() {})),
        const SizedBox(height: 8),
        FilledButton.icon(style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)), onPressed: can ? _send : null, icon: const Icon(Icons.send_rounded), label: Text(_busy ? 'بيبعت…' : 'ابعت')),
      ]),
    );
  }
}
