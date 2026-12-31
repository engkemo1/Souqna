import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/pick.dart';

String _t(Object? v) => v == null ? '' : v.toString();

const _statuses = <String, String>{'all': 'الكل', 'new': 'جديد', 'contacted': 'اتكلمنا', 'scheduled': 'اتحدد ميعاد', 'done': 'خلص', 'cancelled': 'ملغي'};
const _types = <String, String>{'photoshoot': 'تصوير منتجات', 'design_banner': 'تصميم بنر', 'design_cover': 'تصميم غلاف'};

Color _color(String s) {
  switch (s) {
    case 'new':
      return kOrangeInk;
    case 'done':
      return kOk;
    case 'cancelled':
      return kSale;
    default:
      return kNavy;
  }
}

/// Services stores ask Twist for (photography, banner and cover design): follow each one up from the phone.
class AdminServicesScreen extends StatefulWidget {
  const AdminServicesScreen({super.key});

  @override
  State<AdminServicesScreen> createState() => _AdminServicesScreenState();
}

class _AdminServicesScreenState extends State<AdminServicesScreen> with PickMany {
  late Future<Map<String, dynamic>> _future = _load();
  String _status = 'all';

  Future<Map<String, dynamic>> _load() => context.read<AdminRepository>().services(status: _status);

  Future<void> _refresh() async {
    final next = _load();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  Future<void> _open(Map<String, dynamic> r) async {
    final changed = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      backgroundColor: Colors.white,
      builder: (_) => _ServiceSheet(request: r),
    );
    if (changed == true) _refresh();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: navyAppBar(title: 'خدمات المحلات', subtitle: 'طلبات المحلات علينا'),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snap) {
          final data = snap.data;
          final counts = data?['counts'] is Map ? Map<String, dynamic>.from(data!['counts'] as Map) : <String, dynamic>{};
          return Column(
            children: [
              SizedBox(
                height: 52,
                child: ListView(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.fromLTRB(8, 8, 8, 0),
                  children: [
                    for (final e in _statuses.entries)
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 4),
                        child: ChoiceChip(
                          label: Text(counts[e.key] == null ? e.value : '${e.value} (${counts[e.key]})'),
                          selected: _status == e.key,
                          onSelected: (_) {
                            _status = e.key;
                            _refresh();
                          },
                        ),
                      ),
                  ],
                ),
              ),
              Expanded(
                child: snap.connectionState != ConnectionState.done
                    ? const LoadingView()
                    : snap.hasError
                        ? ErrorView(message: errorText(snap.error), onRetry: _refresh)
                        : _list(data!),
              ),
            ],
          );
        },
      ),
    );
  }

  Widget _list(Map<String, dynamic> data) {
    final raw = data['items'];
    final items = raw is List ? raw.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : <Map<String, dynamic>>[];
    final repo = context.read<AdminRepository>();
    return withPickBar<Map<String, dynamic>>(
      items: items,
      idOf: (r) => (r['id'] as num).toInt(),
      onDone: _refresh,
      actions: [
        PickAction(
          label: 'غيّر الحالة',
          icon: Icons.checklist,
          main: true,
          optionsTitle: 'الحالة الجديدة',
          options: () async => _statuses.entries.where((e) => e.key != 'all').toList(),
          run: (r, status) => repo.updateService((r['id'] as num).toInt(), status: status),
          done: 'اتغيّرت الحالة',
        ),
      ],
      child: RefreshIndicator(
      onRefresh: _refresh,
      child: items.isEmpty
          ? scrollableState(context, const EmptyView(message: 'مفيش طلبات خدمات هنا.'))
          : ListView.builder(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(12, 10, 12, 24),
              itemCount: items.length,
              itemBuilder: (context, i) {
                final r = items[i];
                final c = _color(_t(r['status']));
                return Container(
                  margin: const EdgeInsets.only(bottom: 10),
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
                  child: ListTile(
                    contentPadding: const EdgeInsetsDirectional.only(start: 6, end: 14),
                    leading: pickBox((r['id'] as num).toInt()),
                    onTap: () => _open(r),
                    title: Text(_t(r['store_name']), style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                    subtitle: Text('${_types[_t(r['type'])] ?? _t(r['type'])} · ${formatDateTime(serverTimeIso(_t(r['created_at'])))}'),
                    trailing: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                      decoration: BoxDecoration(color: c.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(20)),
                      child: Text(_statuses[_t(r['status'])] ?? _t(r['status']), style: TextStyle(color: c, fontSize: 11.5, fontWeight: FontWeight.w800)),
                    ),
                  ),
                );
              },
            ),
      ),
    );
  }
}

class _ServiceSheet extends StatefulWidget {
  const _ServiceSheet({required this.request});

  final Map<String, dynamic> request;

  @override
  State<_ServiceSheet> createState() => _ServiceSheetState();
}

class _ServiceSheetState extends State<_ServiceSheet> {
  late String _status = _t(widget.request['status']);
  late final _note = TextEditingController(text: _t(widget.request['admin_note']));
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await context.read<AdminRepository>().updateService(_id, status: _status, note: _note.text.trim());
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

  int get _id => widget.request['id'] is num ? (widget.request['id'] as num).toInt() : 0;

  Widget _line(String label, String v) => v.isEmpty
      ? const SizedBox.shrink()
      : Padding(
          padding: const EdgeInsets.symmetric(vertical: 3),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            SizedBox(width: 90, child: Text(label, style: const TextStyle(color: kMuted, fontSize: 13))),
            Expanded(child: SelectableText(v, style: const TextStyle(color: kNavy, fontSize: 13.5))),
          ]),
        );

  @override
  Widget build(BuildContext context) {
    final r = widget.request;
    final phone = _t(r['phone']).isNotEmpty ? _t(r['phone']) : _t(r['store_phone']);
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 0, 20, 20 + MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(_t(r['store_name']), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: kNavy)),
            const SizedBox(height: 8),
            _line('الخدمة', '${_types[_t(r['type'])] ?? _t(r['type'])}${_t(r['plan']) == 'monthly' ? ' (شهري)' : ''}'),
            _line('عدد القطع', _t(r['items_count'])),
            _line('الميعاد', _t(r['preferred_date'])),
            _line('الموبايل', phone),
            _line('العنوان', _t(r['store_address'])),
            _line('ملاحظات', _t(r['notes'])),
            if (phone.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Row(children: [
                  Expanded(child: OutlinedButton.icon(onPressed: () => openAppLink(context, 'tel:$phone', external: true), icon: const Icon(Icons.phone_outlined, size: 18), label: const Text('اتصل'))),
                  const SizedBox(width: 10),
                  Expanded(
                    child: OutlinedButton.icon(
                      style: OutlinedButton.styleFrom(foregroundColor: const Color(0xFF1FA855)),
                      onPressed: () => openAppLink(context, 'https://wa.me/2${phone.replaceFirst(RegExp(r'^\+?2?'), '')}', external: true),
                      icon: const Icon(Icons.chat_outlined, size: 18),
                      label: const Text('واتساب'),
                    ),
                  ),
                ]),
              ),
            const SizedBox(height: 14),
            const Text('الحالة', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
            const SizedBox(height: 8),
            Wrap(spacing: 8, children: [
              for (final e in _statuses.entries.where((e) => e.key != 'all')) ChoiceChip(label: Text(e.value), selected: _status == e.key, onSelected: (_) => setState(() => _status = e.key)),
            ]),
            const SizedBox(height: 12),
            TextField(controller: _note, maxLength: 500, minLines: 2, maxLines: 4, decoration: const InputDecoration(labelText: 'ملاحظة داخلية')),
            if (_error != null) Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700)),
            const SizedBox(height: 8),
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
