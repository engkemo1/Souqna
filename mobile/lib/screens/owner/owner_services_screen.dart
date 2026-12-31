import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

String _t(Object? v) => v == null ? '' : v.toString();

const _types = <String, String>{'photoshoot': 'تصوير منتجات', 'design_banner': 'تصميم بنر', 'design_cover': 'تصميم غلاف'};
const _statuses = <String, String>{'new': 'اتبعت', 'contacted': 'اتكلمنا معاك', 'scheduled': 'اتحدد ميعاد', 'done': 'خلص', 'cancelled': 'ملغي'};

Color _statusColor(String s) {
  switch (s) {
    case 'done':
      return kOk;
    case 'cancelled':
      return kSale;
    case 'new':
      return kOrangeInk;
    default:
      return kNavy;
  }
}

/// Services Twist offers the shop: product photography and banner / cover design. Request one and follow it here.
class OwnerServicesScreen extends StatefulWidget {
  const OwnerServicesScreen({super.key});

  @override
  State<OwnerServicesScreen> createState() => _OwnerServicesScreenState();
}

class _OwnerServicesScreenState extends State<OwnerServicesScreen> {
  late Future<List<Map<String, dynamic>>> _future = _load();

  Future<List<Map<String, dynamic>>> _load() => context.read<Repository>().ownerServices();

  Future<void> _refresh() async {
    final next = _load();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  Future<void> _request(String kind) async {
    final sent = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      backgroundColor: Colors.white,
      builder: (_) => _RequestSheet(kind: kind),
    );
    if (sent == true && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('وصل طلبك. هنكلمك قريب')));
      _refresh();
    }
  }

  Widget _offer(IconData icon, String title, String sub, String kind) => Expanded(
        child: InkWell(
          borderRadius: BorderRadius.circular(18),
          onTap: () => _request(kind),
          child: Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(width: 42, height: 42, decoration: BoxDecoration(color: const Color(0xFFFFF0E4), borderRadius: BorderRadius.circular(12)), child: Icon(icon, color: kOrange)),
                const SizedBox(height: 10),
                Text(title, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                const SizedBox(height: 2),
                Text(sub, style: const TextStyle(color: kMuted, fontSize: 12, height: 1.4)),
              ],
            ),
          ),
        ),
      );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: navyAppBar(title: 'خدمات من Twist', subtitle: 'تصوير وتصميم'),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: FutureBuilder<List<Map<String, dynamic>>>(
          future: _future,
          builder: (context, snap) {
            final items = snap.data ?? const <Map<String, dynamic>>[];
            return ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(14, 14, 14, 30),
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _offer(Icons.photo_camera_outlined, 'تصوير منتجات', 'مرة واحدة أو اشتراك شهري', 'photoshoot'),
                    const SizedBox(width: 10),
                    _offer(Icons.palette_outlined, 'تصميم بنر أو غلاف', 'تصميم جاهز لمحلك', 'design'),
                  ],
                ),
                const SizedBox(height: 18),
                const Text('طلباتك', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 16)),
                const SizedBox(height: 8),
                if (snap.connectionState != ConnectionState.done)
                  const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator(strokeWidth: 2.5)))
                else if (snap.hasError)
                  ErrorView(message: errorText(snap.error), onRetry: _refresh)
                else if (items.isEmpty)
                  const Padding(padding: EdgeInsets.only(top: 20), child: EmptyView(message: 'لسه ما طلبتش خدمة.'))
                else
                  for (final r in items)
                    Container(
                      margin: const EdgeInsets.only(bottom: 10),
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Expanded(child: Text(_types[_t(r['type'])] ?? _t(r['type']), style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy))),
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                                decoration: BoxDecoration(color: _statusColor(_t(r['status'])).withValues(alpha: 0.12), borderRadius: BorderRadius.circular(20)),
                                child: Text(_statuses[_t(r['status'])] ?? _t(r['status']), style: TextStyle(color: _statusColor(_t(r['status'])), fontSize: 11.5, fontWeight: FontWeight.w800)),
                              ),
                            ],
                          ),
                          const SizedBox(height: 4),
                          Text(formatDateTime(serverIso(_t(r['created_at']))), style: const TextStyle(color: kMuted, fontSize: 12)),
                          if (_t(r['admin_note']).isNotEmpty)
                            Padding(
                              padding: const EdgeInsets.only(top: 8),
                              child: Container(
                                width: double.infinity,
                                padding: const EdgeInsets.all(10),
                                decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(10)),
                                child: Text('من Twist: ${_t(r['admin_note'])}', style: const TextStyle(color: kNavy, fontSize: 13)),
                              ),
                            ),
                        ],
                      ),
                    ),
              ],
            );
          },
        ),
      ),
    );
  }
}

/// Server times are UTC `YYYY-MM-DD HH:MM:SS`.
String? serverIso(String v) {
  if (v.isEmpty) return null;
  final t = v.contains('T') ? v : v.replaceFirst(' ', 'T');
  return RegExp(r'(Z|[+-]\d\d:?\d\d)$').hasMatch(t) ? t : '${t}Z';
}

class _RequestSheet extends StatefulWidget {
  const _RequestSheet({required this.kind});

  final String kind; // photoshoot | design

  @override
  State<_RequestSheet> createState() => _RequestSheetState();
}

class _RequestSheetState extends State<_RequestSheet> {
  final _form = GlobalKey<FormState>();
  final _items = TextEditingController();
  final _date = TextEditingController();
  final _phone = TextEditingController();
  final _notes = TextEditingController();
  String _plan = 'once';
  String _what = 'banner';
  bool _busy = false;
  String? _error;

  bool get _photo => widget.kind == 'photoshoot';

  @override
  void dispose() {
    for (final c in [_items, _date, _phone, _notes]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _pickDate() async {
    final now = DateTime.now();
    final d = await showDatePicker(context: context, initialDate: now.add(const Duration(days: 2)), firstDate: now, lastDate: now.add(const Duration(days: 120)));
    if (d != null) _date.text = '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
  }

  Future<void> _send() async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    final repo = context.read<Repository>();
    try {
      if (_photo) {
        await repo.requestPhotoshoot(plan: _plan, items: int.tryParse(_items.text.trim()), date: _date.text.trim(), phone: _phone.text.trim(), notes: _notes.text.trim());
      } else {
        await repo.requestDesign(what: _what, notes: _notes.text.trim());
      }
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
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(_photo ? 'طلب تصوير منتجات' : 'طلب تصميم', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: kNavy)),
              const SizedBox(height: 14),
              if (_photo) ...[
                Wrap(spacing: 8, children: [
                  ChoiceChip(label: const Text('مرة واحدة'), selected: _plan == 'once', onSelected: (_) => setState(() => _plan = 'once')),
                  ChoiceChip(label: const Text('اشتراك شهري'), selected: _plan == 'monthly', onSelected: (_) => setState(() => _plan = 'monthly')),
                ]),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _items,
                  keyboardType: TextInputType.number,
                  inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                  decoration: const InputDecoration(labelText: 'عدد القطع تقريباً'),
                  validator: (v) {
                    final n = int.tryParse((v ?? '').trim());
                    return n == null || n < 1 || n > 5000 ? 'اكتب عدد من 1 لـ 5000' : null;
                  },
                ),
                const SizedBox(height: 12),
                TextFormField(controller: _date, readOnly: true, onTap: _pickDate, decoration: const InputDecoration(labelText: 'الميعاد المناسب (اختياري)', suffixIcon: Icon(Icons.calendar_month_outlined))),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _phone,
                  keyboardType: TextInputType.phone,
                  textDirection: TextDirection.ltr,
                  inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                  decoration: const InputDecoration(labelText: 'موبايل للتواصل (اختياري)', hintText: '01XXXXXXXXX'),
                  validator: (v) => (v ?? '').trim().isEmpty || RegExp(r'^01[0125][0-9]{8}$').hasMatch(v!.trim()) ? null : 'رقم موبايل مصري صحيح',
                ),
              ] else
                Wrap(spacing: 8, children: [
                  ChoiceChip(label: const Text('بنر'), selected: _what == 'banner', onSelected: (_) => setState(() => _what = 'banner')),
                  ChoiceChip(label: const Text('غلاف'), selected: _what == 'cover', onSelected: (_) => setState(() => _what = 'cover')),
                ]),
              const SizedBox(height: 12),
              TextFormField(controller: _notes, maxLength: 500, minLines: 2, maxLines: 4, decoration: const InputDecoration(labelText: 'ملاحظات (اختياري)')),
              if (_error != null) Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700)),
              const SizedBox(height: 8),
              FilledButton(
                style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)),
                onPressed: _busy ? null : _send,
                child: _busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white)) : const Text('ابعت الطلب', style: TextStyle(fontWeight: FontWeight.w900)),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
