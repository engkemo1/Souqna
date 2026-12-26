import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../../config/app_config.dart';
import '../../config/contact.dart';
import '../../data/admin_repository.dart';
import '../../models/admin_extra.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/net_image.dart';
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

  Future<void> _sheet(Widget sheet) async {
    final changed = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (_) => sheet,
    );
    if (changed == true && mounted) _refresh();
  }

  /// Opening the talk marks it as read, so the orange mark goes away.
  Future<void> _talk(AdminRequest r) async {
    final repo = context.read<AdminRepository>();
    await _sheet(_TalkSheet(request: r));
    if (!r.unread) return;
    try {
      await repo.adminCall('POST', '/custom-requests/${r.id}/seen');
      if (mounted) _refresh();
    } catch (_) {
      // it stays marked as unread
    }
  }

  void _zoom(String url) => showDialog<void>(
        context: context,
        builder: (dialog) => GestureDetector(
          onTap: () => Navigator.pop(dialog),
          child: InteractiveViewer(maxScale: 5, child: Center(child: Image.network(url, fit: BoxFit.contain))),
        ),
      );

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
              final fresh = r.status == 'new' || r.unread;
              final offer = r.offers.isEmpty ? null : r.offers.first;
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
                          child: Text(r.unread ? 'رسالة جديدة' : _labels[r.status] ?? r.status, style: TextStyle(color: fresh ? kOrangeInk : kNavy, fontSize: 12, fontWeight: FontWeight.w700)),
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text('${r.name} · ${r.phone}${r.place.isEmpty ? '' : ' · ${r.place}'}', style: const TextStyle(color: kMuted, fontSize: 12.5)),
                    if (r.extra.isNotEmpty) Text(r.extra, style: const TextStyle(fontSize: 12.5)),
                    if (r.budget.isNotEmpty) Text('ميزانية: ${r.budget}', style: const TextStyle(fontSize: 12.5)),
                    if (r.details.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text(r.details, maxLines: 4, overflow: TextOverflow.ellipsis, style: const TextStyle(height: 1.5))),
                    if (r.pictures.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: 8),
                        child: SizedBox(
                          height: 92,
                          child: ListView.separated(
                            scrollDirection: Axis.horizontal,
                            itemCount: r.pictures.length,
                            separatorBuilder: (_, __) => const SizedBox(width: 8),
                            itemBuilder: (_, n) {
                              final url = '${AppConfig.apiBase}${r.pictures[n]}';
                              return GestureDetector(onTap: () => _zoom(url), child: ClipRRect(borderRadius: BorderRadius.circular(12), child: SizedBox(width: 84, height: 92, child: NetImage(url: url))));
                            },
                          ),
                        ),
                      ),
                    if (r.sizesText.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text('المقاسات: ${r.sizesText}', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600))),
                    if (offer != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 6),
                        child: Text('العرض: ${formatEgp(offer['price'] is num ? offer['price'] as num : 0)} · ${customOfferLabels['${offer['status']}'] ?? ''}', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: kOrangeInk)),
                      ),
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
                          onPressed: () => openAppLink(context, 'https://wa.me/${_wa(r.phone)}${_waText(r)}', external: true),
                          icon: const Icon(Icons.chat_outlined, color: Color(0xFF1FA855)),
                          tooltip: 'واتساب',
                        ),
                        if (!r.sourcing)
                          IconButton(onPressed: () => _talk(r), icon: Icon(Icons.forum_outlined, color: r.unread ? kOrange : kNavy), tooltip: 'الرسايل'),
                        const Spacer(),
                        if (!r.sourcing && r.status != 'done' && r.status != 'cancelled') ...[
                          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 44), padding: const EdgeInsets.symmetric(horizontal: 14)), onPressed: () => _sheet(_OfferSheet(request: r)), child: const Text('عرض سعر')),
                          const SizedBox(width: 6),
                        ],
                        FilledButton.tonal(style: FilledButton.styleFrom(minimumSize: const Size(0, 44), padding: const EdgeInsets.symmetric(horizontal: 14)), onPressed: () => _edit(r), child: const Text('تحديث')),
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

  /// The message is ready with the link of the customer's own page; the team only presses send.
  String _waText(AdminRequest r) {
    if (r.trackPath.isEmpty) return '';
    final offered = r.offers.isNotEmpty && r.offers.first['status'] == 'sent';
    final text = offered ? 'أهلاً ${r.name}، عرض السعر لطلب التصميم جاهز. شوفه ووافق أو اطلب تعديل من هنا:' : 'أهلاً ${r.name}، بخصوص طلب التصميم من Twist. تابع طلبك من هنا:';
    return '?text=${Uri.encodeComponent('$text\n${AppConfig.apiBase}${r.trackPath}')}';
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

int? _number(String v) {
  const ar = '٠١٢٣٤٥٦٧٨٩';
  final latin = v.split('').map((c) => ar.contains(c) ? '${ar.indexOf(c)}' : c).join();
  return int.tryParse(latin.replaceAll(RegExp(r'[^0-9]'), ''));
}

/// The price the customer sees on his page: he accepts it or asks for a change.
class _OfferSheet extends StatefulWidget {
  const _OfferSheet({required this.request});

  final AdminRequest request;

  @override
  State<_OfferSheet> createState() => _OfferSheetState();
}

class _OfferSheetState extends State<_OfferSheet> {
  final _price = TextEditingController();
  final _deposit = TextEditingController();
  final _days = TextEditingController();
  final _note = TextEditingController();
  Uint8List? _photo;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    if (widget.request.offers.isEmpty) return;
    final last = widget.request.offers.first;
    _price.text = '${last['price'] ?? ''}';
    _deposit.text = '${last['deposit'] ?? ''}';
    _days.text = '${last['days'] ?? ''}';
  }

  @override
  void dispose() {
    for (final c in [_price, _deposit, _days, _note]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _pick() async {
    final x = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1400, imageQuality: 85);
    final bytes = await x?.readAsBytes();
    if (bytes != null && mounted) setState(() => _photo = bytes);
  }

  Future<void> _send() async {
    final price = _number(_price.text);
    if (price == null || price < 1) {
      setState(() => _error = 'اكتب السعر');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final messenger = ScaffoldMessenger.of(context);
    try {
      await context.read<AdminRepository>().sendCustomOffer(widget.request.id, price: price, deposit: _number(_deposit.text), days: _number(_days.text), note: _note.text.trim(), photo: _photo);
      if (!mounted) return;
      Navigator.pop(context, true);
      messenger.showSnackBar(const SnackBar(content: Text('العرض ظهر للعميل. دوس واتساب وابعتله اللينك.')));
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
    final photo = _photo;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 16, 20, 16 + MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('عرض سعر لـ ${widget.request.name}', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: kNavy)),
            const SizedBox(height: 12),
            TextField(controller: _price, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'السعر كله (ج.م)')),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(child: TextField(controller: _deposit, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'العربون'))),
                const SizedBox(width: 10),
                Expanded(child: TextField(controller: _days, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'يخلص في كام يوم'))),
              ],
            ),
            const SizedBox(height: 10),
            TextField(controller: _note, minLines: 2, maxLines: 4, maxLength: 1000, decoration: const InputDecoration(labelText: 'تفاصيل للعميل: الخامة، الطباعة، شامل إيه')),
            if (photo == null)
              OutlinedButton.icon(onPressed: _pick, icon: const Icon(Icons.add_photo_alternate_outlined), label: const Text('صورة شكل التصميم (اختياري)'))
            else
              Stack(
                children: [
                  ClipRRect(borderRadius: BorderRadius.circular(14), child: Image.memory(photo, height: 150, width: double.infinity, fit: BoxFit.cover)),
                  PositionedDirectional(top: 6, end: 6, child: IconButton.filled(style: IconButton.styleFrom(backgroundColor: Colors.black54), onPressed: () => setState(() => _photo = null), icon: const Icon(Icons.close, size: 18))),
                ],
              ),
            if (_error != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_error!, style: const TextStyle(color: kSale))),
            const SizedBox(height: 14),
            FilledButton(
              onPressed: _busy ? null : _send,
              child: _busy ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : const Text('ابعت العرض'),
            ),
          ],
        ),
      ),
    );
  }
}

/// What was said on the request's page, and a reply the customer reads there.
class _TalkSheet extends StatefulWidget {
  const _TalkSheet({required this.request});

  final AdminRequest request;

  @override
  State<_TalkSheet> createState() => _TalkSheetState();
}

class _TalkSheetState extends State<_TalkSheet> {
  final _body = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _body.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final text = _body.text.trim();
    if (text.isEmpty) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await context.read<AdminRepository>().replyCustomRequest(widget.request.id, text);
      if (mounted) Navigator.pop(context, true);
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
    final messages = widget.request.messages;
    return Padding(
      padding: EdgeInsets.fromLTRB(16, 16, 16, 16 + MediaQuery.of(context).viewInsets.bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(widget.request.name, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: kNavy)),
          const SizedBox(height: 10),
          if (messages.isEmpty) const Text('مفيش رسايل لسه. اكتب للعميل وهيشوفها في صفحة طلبه.', style: TextStyle(color: kMuted)),
          Flexible(
            child: ListView.builder(
              shrinkWrap: true,
              reverse: true,
              itemCount: messages.length,
              itemBuilder: (_, i) {
                final m = messages[messages.length - 1 - i];
                final his = m['who'] == 'customer';
                final image = '${m['image'] ?? ''}';
                return Align(
                  alignment: his ? AlignmentDirectional.centerStart : AlignmentDirectional.centerEnd,
                  child: Container(
                    margin: const EdgeInsets.only(bottom: 8),
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
                    constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.75),
                    decoration: BoxDecoration(color: his ? const Color(0xFFFFF3EB) : kSurface, borderRadius: BorderRadius.circular(14)),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        if (image.isNotEmpty) ClipRRect(borderRadius: BorderRadius.circular(10), child: SizedBox(width: 180, height: 140, child: NetImage(url: '${AppConfig.apiBase}$image'))),
                        if ('${m['body'] ?? ''}'.isNotEmpty) Text('${m['body']}', style: const TextStyle(height: 1.5)),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),
          if (_error != null) Text(_error!, style: const TextStyle(color: kSale)),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(child: TextField(controller: _body, minLines: 1, maxLines: 4, decoration: const InputDecoration(hintText: 'رد على العميل'))),
              const SizedBox(width: 8),
              IconButton.filled(
                tooltip: 'ابعت',
                onPressed: _busy ? null : _send,
                icon: _busy ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : const Icon(Icons.send),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
