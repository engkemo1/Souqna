import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../config/contact.dart';
import '../../data/admin_repository.dart';
import '../../models/admin_extra.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/pick.dart';

/// Requests that come from the shopper app: custom design / manufacturing, and "can't find it, source it".
class AdminRequestsScreen extends StatelessWidget {
  const AdminRequestsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: AppBar(
          backgroundColor: kNavy,
          foregroundColor: Colors.white,
          title: const Text('طلبات العملاء', style: TextStyle(fontWeight: FontWeight.w800)),
          bottom: const TabBar(
            indicatorColor: kOrange,
            labelColor: Colors.white,
            unselectedLabelColor: Color(0xB3FFFFFF),
            tabs: [Tab(text: 'تصميم خاص وتصنيع'), Tab(text: 'مش لاقيها')],
          ),
        ),
        body: const TabBarView(children: [_RequestsList(sourcing: false), _RequestsList(sourcing: true)]),
      ),
    );
  }
}

class _RequestsList extends StatefulWidget {
  const _RequestsList({required this.sourcing});

  final bool sourcing;

  @override
  State<_RequestsList> createState() => _RequestsListState();
}

class _RequestsListState extends State<_RequestsList> with AutomaticKeepAliveClientMixin, PickMany {
  String _term = '';
  late Future<List<AdminRequest>> _future = context.read<AdminRepository>().requests(sourcing: widget.sourcing);

  @override
  bool get wantKeepAlive => true;

  Map<String, String> get _labels => widget.sourcing ? sourcingStatusLabels : customStatusLabels;

  Future<void> _refresh() async {
    final next = context.read<AdminRepository>().requests(sourcing: widget.sourcing);
    setState(() => _future = next);
    try {
      await next;
    } catch (_) {}
  }

  Future<void> _edit(AdminRequest r) async {
    final changed = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (_) => _EditSheet(request: r, labels: _labels),
    );
    if (changed == true) _refresh();
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return FutureBuilder<List<AdminRequest>>(
      future: _future,
      builder: (context, snap) {
        if (snap.connectionState != ConnectionState.done) return const LoadingView();
        if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
        final all = snap.requireData;
        final items = _term.isEmpty ? all : all.where((r) => '${r.name} ${r.phone} ${r.title}'.toLowerCase().contains(_term)).toList();
        if (all.isEmpty) return const EmptyState(icon: Icons.inbox_outlined, title: 'مفيش طلبات لسه');
        final repo = context.read<AdminRepository>();
        return withPickBar<AdminRequest>(
          items: items,
          idOf: (r) => r.id,
          onDone: _refresh,
          actions: [
            PickAction(label: 'غيّر الحالة', icon: Icons.checklist, main: true, optionsTitle: 'الحالة الجديدة', options: () async => _labels.entries.toList(), run: (r, status) => repo.updateRequest(r, status: status), done: 'اتغيّرت الحالة'),
            PickAction(label: 'حذف', icon: Icons.delete_outline, danger: true, run: (r, _) async => repo.adminCall('DELETE', '${r.sourcing ? '/sourcing' : '/custom-requests'}/${r.id}'), done: 'اتحذفوا'),
          ],
          child: RefreshIndicator(
          onRefresh: _refresh,
          child: ListView.separated(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.all(12),
            itemCount: items.length + 1,
            separatorBuilder: (_, __) => const SizedBox(height: 10),
            itemBuilder: (context, i) {
              if (i == 0) {
                  return TextField(
                    decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'دوّر بالاسم أو الرقم أو الطلب', isDense: true),
                    onChanged: (v) => setState(() => _term = v.trim().toLowerCase()),
                  );
                }
                i -= 1;
              final r = items[i];
              final fresh = r.status == 'new';
              return Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: fresh ? kOrange : kLine, width: fresh ? 1.5 : 1),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        pickBox(r.id),
                        const SizedBox(width: 4),
                        Expanded(child: Text(r.title.isEmpty ? 'طلب' : r.title, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 15))),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                          decoration: BoxDecoration(color: (fresh ? kOrange : kNavy).withValues(alpha: 0.12), borderRadius: BorderRadius.circular(8)),
                          child: Text(_labels[r.status] ?? r.status, style: TextStyle(color: fresh ? kOrangeInk : kNavy, fontSize: 12, fontWeight: FontWeight.w700)),
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text('${r.name} · ${r.phone}${r.place.isEmpty ? '' : ' · ${r.place}'}', style: const TextStyle(color: kMuted, fontSize: 12.5)),
                    if (r.extra.isNotEmpty) Text(r.extra, style: const TextStyle(fontSize: 12.5)),
                    if (r.budget.isNotEmpty) Text('ميزانية: ${r.budget}', style: const TextStyle(fontSize: 12.5)),
                    if (r.details.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text(r.details, maxLines: 4, overflow: TextOverflow.ellipsis, style: const TextStyle(height: 1.5))),
                    if (r.link.isNotEmpty)
                      TextButton.icon(
                        onPressed: () => openAppLink(context, r.link, external: true),
                        icon: const Icon(Icons.link, size: 18),
                        label: const Text('افتح اللينك'),
                      ),
                    if (r.price != null) Text('السعر: ${formatEgp(r.price!)}', style: const TextStyle(fontWeight: FontWeight.w800, color: kOk)),
                    if (r.note.isNotEmpty) Text('ملاحظة: ${r.note}', style: const TextStyle(color: kMuted, fontSize: 12.5)),
                    const SizedBox(height: 6),
                    Row(
                      children: [
                        IconButton(onPressed: () => openAppLink(context, 'tel:${r.phone}', external: true), icon: const Icon(Icons.phone_outlined, color: kNavy), tooltip: 'اتصل'),
                        IconButton(
                          onPressed: () => openAppLink(context, 'https://wa.me/${_wa(r.phone)}', external: true),
                          icon: const Icon(Icons.chat_outlined, color: Color(0xFF1FA855)),
                          tooltip: 'واتساب',
                        ),
                        const Spacer(),
                        FilledButton.tonal(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: () => _edit(r), child: const Text('تحديث')),
                      ],
                    ),
                  ],
                ),
              );
            },
          ),
          ),
        );
      },
    );
  }

  /// 01xxxxxxxxx -> 201xxxxxxxxx for wa.me
  String _wa(String phone) {
    final d = phone.replaceAll(RegExp(r'\D'), '');
    if (d.startsWith('20')) return d;
    if (d.startsWith('0')) return '2$d';
    return d.isEmpty ? Contact.whatsapp : d;
  }
}

class _EditSheet extends StatefulWidget {
  const _EditSheet({required this.request, required this.labels});

  final AdminRequest request;
  final Map<String, String> labels;

  @override
  State<_EditSheet> createState() => _EditSheetState();
}

class _EditSheetState extends State<_EditSheet> {
  late String _status = widget.labels.containsKey(widget.request.status) ? widget.request.status : widget.labels.keys.first;
  late final _note = TextEditingController(text: widget.request.note);
  late final _price = TextEditingController(text: widget.request.price?.round().toString() ?? '');
  bool _saving = false;
  String? _error;

  @override
  void dispose() {
    _note.dispose();
    _price.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await context.read<AdminRepository>().updateRequest(
            widget.request,
            status: _status,
            note: _note.text.trim(),
            price: int.tryParse(_price.text.trim()),
          );
      if (!mounted) return;
      Navigator.pop(context, true);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _saving = false;
        _error = errorText(e);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 16, 20, 16 + MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('تحديث الطلب', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: kNavy)),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 4,
              children: [
                for (final e in widget.labels.entries)
                  ChoiceChip(label: Text(e.value), selected: _status == e.key, onSelected: (_) => setState(() => _status = e.key)),
              ],
            ),
            const SizedBox(height: 12),
            TextField(controller: _price, keyboardType: TextInputType.number, decoration: InputDecoration(labelText: widget.request.sourcing ? 'سعر العرض (ج.م)' : 'السعر المتفق عليه (ج.م)')),
            const SizedBox(height: 12),
            TextField(controller: _note, minLines: 2, maxLines: 4, decoration: const InputDecoration(labelText: 'ملاحظة داخلية')),
            if (_error != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_error!, style: const TextStyle(color: kSale))),
            const SizedBox(height: 14),
            FilledButton(
              onPressed: _saving ? null : _save,
              child: _saving ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : const Text('حفظ'),
            ),
          ],
        ),
      ),
    );
  }
}
