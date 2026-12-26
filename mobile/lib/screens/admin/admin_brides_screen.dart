import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../../config/app_config.dart';
import '../../data/admin_repository.dart';
import '../../models/bride.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/format.dart';
import '../../util/phone.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/net_image.dart';

String _photo(String path) => path.startsWith('http') ? path : '${AppConfig.apiBase}$path';
String _wa(String phone) {
  final d = cleanPhone(phone);
  return d.startsWith('0') ? '2$d' : d;
}

/// «جهاز العروسة»: every bride who wrote her list.
class AdminBridesScreen extends StatefulWidget {
  const AdminBridesScreen({super.key});

  @override
  State<AdminBridesScreen> createState() => _AdminBridesScreenState();
}

class _AdminBridesScreenState extends State<AdminBridesScreen> {
  String _status = 'all';
  late Future<({List<Map<String, dynamic>> items, Map<String, dynamic> counts})> _future = context.read<AdminRepository>().brides(_status);

  Future<void> _refresh() async {
    final next = context.read<AdminRepository>().brides(_status);
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: navyAppBar(title: 'جهاز العروسة', subtitle: 'جهّز اختيارات وانشرها'),
      body: Column(
        children: [
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.fromLTRB(12, 12, 12, 4),
            child: Row(
              children: [
                for (final e in {'all': 'الكل', ...brideStatusForTeam}.entries)
                  Padding(
                    padding: const EdgeInsetsDirectional.only(end: 8),
                    child: ChoiceChip(
                      label: Text(e.value),
                      selected: _status == e.key,
                      showCheckmark: false,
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
            child: FutureBuilder<({List<Map<String, dynamic>> items, Map<String, dynamic> counts})>(
              future: _future,
              builder: (context, snap) {
                if (snap.connectionState != ConnectionState.done) return const LoadingView();
                if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
                final items = snap.requireData.items;
                if (items.isEmpty) return const EmptyState(icon: Icons.diamond_outlined, title: 'مفيش طلبات هنا');
                return RefreshIndicator(
                  onRefresh: _refresh,
                  child: ListView.separated(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.all(12),
                    itemCount: items.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 10),
                    itemBuilder: (context, i) {
                      final b = items[i];
                      int n(String k) => b[k] is num ? (b[k] as num).toInt() : 0;
                      return Material(
                        color: Colors.white,
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18), side: BorderSide(color: b['unread'] == true ? kOrange : kLine, width: b['unread'] == true ? 1.5 : 1)),
                        clipBehavior: Clip.antiAlias,
                        child: ListTile(
                          contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                          onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => AdminBrideScreen(id: n('id')))).then((_) => _refresh()),
                          title: Text('${b['name']}', style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                          subtitle: Text(
                            [
                              if ('${b['weddingDate'] ?? ''}'.isNotEmpty) 'الفرح ${brideMonth('${b['weddingDate']}')}',
                              'ليها اختيارات ${n('covered')} من ${n('items')}',
                              if (n('chosen') > 0) 'اختارت ${n('chosen')}',
                              if (n('budget') > 0) 'الميزانية ${formatEgp(n('budget'))}',
                            ].join(' · '),
                          ),
                          trailing: Text(n('more') > 0 ? 'عاوزة غيرهم' : brideStatusForTeam['${b['status']}'] ?? '', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: b['unread'] == true || n('more') > 0 ? kOrangeInk : kMuted)),
                        ),
                      );
                    },
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}

/// One bride: add choices with the camera, publish them, then follow what she picked.
class AdminBrideScreen extends StatefulWidget {
  const AdminBrideScreen({super.key, required this.id});

  final int id;

  @override
  State<AdminBrideScreen> createState() => _AdminBrideScreenState();
}

class _AdminBrideScreenState extends State<AdminBrideScreen> {
  final _reply = TextEditingController();
  BrideRequest? _r;
  List<Map<String, dynamic>> _suppliers = const [];
  Object? _error;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _reply.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final d = await context.read<AdminRepository>().bride(widget.id);
      if (!mounted) return;
      setState(() {
        _r = d.request;
        _suppliers = d.suppliers;
        _error = null;
      });
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  Future<bool> _call(String method, {String path = '', Object? body, String? done}) async {
    setState(() => _busy = true);
    final messenger = ScaffoldMessenger.of(context);
    try {
      final r = await context.read<AdminRepository>().brideCall(method, widget.id, path: path, body: body);
      if (!mounted) return false;
      setState(() => _r = r);
      if (done != null) messenger.showSnackBar(SnackBar(content: Text(done)));
      return true;
    } catch (e) {
      if (mounted) messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
      return false;
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _add(BrideItem it, {BrideOption? edit}) async {
    final r = await showModalBottomSheet<BrideRequest>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (_) => _OptionSheet(requestId: widget.id, item: it, suppliers: _suppliers, edit: edit, onSaved: (r) {
        if (mounted) setState(() => _r = r);
      }),
    );
    if (r != null && mounted) setState(() => _r = r);
  }

  Future<void> _status(BrideRequest r) async {
    final next = await showModalBottomSheet<String>(
      context: context,
      backgroundColor: Colors.white,
      builder: (sheet) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            for (final e in brideStatusForTeam.entries) ListTile(title: Text(e.value), trailing: r.status == e.key ? const Icon(Icons.check, color: kOrange) : null, onTap: () => Navigator.pop(sheet, e.key)),
          ],
        ),
      ),
    );
    if (next != null && next != r.status) await _call('PATCH', body: {'status': next}, done: 'اتغيّرت الحالة');
  }

  Future<void> _removeOption(BrideOption o) async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: Text('تحذف «${o.title}»؟'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialog, false), child: const Text('رجوع')),
          FilledButton(style: FilledButton.styleFrom(backgroundColor: kSale, minimumSize: const Size(0, 44)), onPressed: () => Navigator.pop(dialog, true), child: const Text('احذف')),
        ],
      ),
    );
    if (yes == true) await _call('DELETE', path: '/options/${o.id}');
  }

  void _whatsapp(BrideRequest r) {
    final page = '${AppConfig.apiBase}/bride/${r.token}';
    final text = r.status == 'ready' ? 'أهلاً ${r.firstName}، اختيارات جهازك جاهزة بالصور والأسعار. افتحي واختاري اللي يعجبك:\n$page\n\nفعّلي الإشعارات من الصفحة عشان يوصلك أي جديد.' : 'أهلاً ${r.firstName}، معاكي تويست بخصوص جهازك (${r.number}).\nدي صفحتك، تابعي منها كل حاجة:\n$page';
    openAppLink(context, 'https://wa.me/${_wa(r.phone)}?text=${Uri.encodeComponent(text)}', external: true);
  }

  @override
  Widget build(BuildContext context) {
    final r = _r;
    return Scaffold(
      appBar: navyAppBar(title: r == null ? 'جهاز العروسة' : 'جهاز ${r.name}', subtitle: r == null ? null : brideStatusForTeam[r.status]),
      body: r == null
          ? (_error == null ? const LoadingView() : ErrorView(message: errorText(_error), onRetry: _load))
          : RefreshIndicator(onRefresh: _load, child: _content(r)),
      bottomNavigationBar: r == null || r.drafts == 0 || !r.open
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
                child: FilledButton.icon(
                  onPressed: _busy ? null : () => _call('POST', path: '/publish', body: const <String, dynamic>{}, done: 'اتنشرت على صفحتها. ابعتلها اللينك على واتساب.'),
                  icon: const Icon(Icons.send_rounded),
                  label: Text('انشر ${r.drafts} اختيار'),
                ),
              ),
            ),
    );
  }

  Widget _content(BrideRequest r) {
    final locked = const ['confirmed', 'buying', 'delivered'].contains(r.status);
    final priced = r.items.where((i) => i.options.isNotEmpty);
    int sum(int Function(int, int) better) => priced.fold(0, (s, i) => s + i.qty * i.options.map((o) => o.price).reduce(better));
    final low = sum((a, b) => a < b ? a : b);
    final high = sum((a, b) => a > b ? a : b);
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(14, 14, 14, 28),
      children: [
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _fact('الميزانية', r.budget > 0 ? formatEgp(r.budget) : 'مكتبتش'),
              _fact('اختارت بـ', '${formatEgp(r.total)}${r.budget > 0 && r.total > r.budget ? ' (زيادة ${formatEgp(r.total - r.budget)})' : ''}'),
              if (priced.isNotEmpty) _fact('لو خدت من كل حاجة', '${formatEgp(low)} - ${formatEgp(high)}', warn: r.budget > 0 && low > r.budget),
              if (r.total > 0) _fact('المكسب المتوقع', '${formatEgp(r.profit)}${r.uncosted > 0 ? ' (${r.uncosted} من غير تكلفة)' : ''}'),
              if (r.weddingDate.isNotEmpty) _fact('الفرح', brideMonth(r.weddingDate)),
              if (r.sizes.isNotEmpty) _fact('مقاساتها', r.sizes),
              if (r.notes.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text(r.notes, style: const TextStyle(height: 1.5))),
              if (r.photos.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 10),
                  child: Wrap(spacing: 8, runSpacing: 8, children: [for (final p in r.photos) ClipRRect(borderRadius: BorderRadius.circular(10), child: SizedBox(width: 70, height: 70, child: NetImage(url: _photo(p))))]),
                ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 6,
                children: [
                  ActionChip(avatar: const Icon(Icons.chat_outlined, size: 18, color: Color(0xFF1FA855)), label: const Text('واتساب'), onPressed: () => _whatsapp(r)),
                  ActionChip(avatar: const Icon(Icons.phone_outlined, size: 18), label: const Text('اتصل'), onPressed: () => openAppLink(context, 'tel:${r.phone}', external: true)),
                  ActionChip(avatar: const Icon(Icons.flag_outlined, size: 18), label: Text('الحالة: ${brideStatusForTeam[r.status] ?? ''}'), onPressed: _busy ? null : () => _status(r)),
                ],
              ),
            ],
          ),
        ),
        for (final g in r.grouped) ...[
          Padding(padding: const EdgeInsets.only(top: 16, bottom: 8), child: Text(brideGroups[g.key] ?? '', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: kNavy))),
          for (final it in g.value) _item(r, it, locked),
        ],
        const SizedBox(height: 16),
        const Text('الرسايل', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: kNavy)),
        const SizedBox(height: 8),
        for (final m in r.messages)
          Container(
            margin: const EdgeInsets.only(bottom: 8),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(color: m['who'] == 'customer' ? const Color(0xFFFFF3EB) : Colors.white, borderRadius: BorderRadius.circular(14)),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(m['who'] == 'customer' ? r.firstName : 'إحنا', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: kMuted)),
                if ('${m['image'] ?? ''}'.isNotEmpty) ClipRRect(borderRadius: BorderRadius.circular(10), child: SizedBox(width: 180, height: 140, child: NetImage(url: _photo('${m['image']}')))),
                if ('${m['body'] ?? ''}'.isNotEmpty) Text('${m['body']}', style: const TextStyle(height: 1.5)),
              ],
            ),
          ),
        Row(
          children: [
            Expanded(child: TextField(controller: _reply, minLines: 1, maxLines: 4, decoration: const InputDecoration(hintText: 'ردّ عليها'))),
            const SizedBox(width: 8),
            IconButton.filled(
              tooltip: 'ابعت',
              onPressed: _busy
                  ? null
                  : () async {
                      final text = _reply.text.trim();
                      if (text.isNotEmpty && await _call('POST', path: '/message', body: {'body': text})) _reply.clear();
                    },
              icon: const Icon(Icons.send),
            ),
          ],
        ),
      ],
    );
  }

  Widget _fact(String label, String value, {bool warn = false}) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 2),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(width: 128, child: Text(label, style: const TextStyle(color: kMuted, fontSize: 13))),
            Expanded(child: Text(value, style: TextStyle(fontWeight: FontWeight.w700, color: warn ? kSale : kNavy))),
          ],
        ),
      );

  Widget _item(BrideRequest r, BrideItem it, bool locked) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: it.moreNote.isEmpty ? kLine : kOrange)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('${it.name} × ${it.qty}', style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                    if (it.note.isNotEmpty) Text(it.note, style: const TextStyle(color: kMuted, fontSize: 12.5)),
                  ],
                ),
              ),
              if (locked && it.picked > 0)
                FilterChip(label: const Text('اتجابت'), selected: it.bought, onSelected: _busy ? null : (v) => _call('PATCH', path: '/items/${it.id}', body: {'bought': v}))
              else if (r.status != 'cancelled')
                FilledButton.tonalIcon(style: FilledButton.styleFrom(minimumSize: const Size(0, 42), padding: const EdgeInsets.symmetric(horizontal: 12)), onPressed: _busy ? null : () => _add(it), icon: const Icon(Icons.add_a_photo_outlined, size: 18), label: const Text('اختيار')),
            ],
          ),
          if (it.moreNote.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text('عاوزة غيرهم: ${it.moreNote}', style: const TextStyle(color: kOrangeInk, fontWeight: FontWeight.w700, fontSize: 13))),
          for (final o in it.options)
            Padding(
              padding: const EdgeInsets.only(top: 10),
              child: Row(
                children: [
                  ClipRRect(borderRadius: BorderRadius.circular(10), child: SizedBox(width: 54, height: 66, child: NetImage(url: o.images.isEmpty ? '' : _photo(o.images.first)))),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(o.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
                        Text('${formatEgp(o.price)}${o.cost == null ? '' : ' · علينا ${formatEgp(o.cost!)}'}', style: const TextStyle(fontSize: 12.5)),
                        Text([if (o.supplier.isNotEmpty) o.supplier, if (!o.live) 'لسه متنشرش', if (o.picked > 0) 'اختارت ${o.picked}'].join(' · '), style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: o.picked > 0 ? kOk : kMuted)),
                      ],
                    ),
                  ),
                  IconButton(visualDensity: VisualDensity.compact, tooltip: 'عدّل', onPressed: _busy ? null : () => _add(it, edit: o), icon: const Icon(Icons.edit_outlined, size: 20)),
                  IconButton(visualDensity: VisualDensity.compact, tooltip: 'احذف', onPressed: _busy ? null : () => _removeOption(o), icon: const Icon(Icons.delete_outline, size: 20, color: kSale)),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

/// A choice: photos from the camera, the price she sees, and what stays with the team (cost and where it comes from).
class _OptionSheet extends StatefulWidget {
  const _OptionSheet({required this.requestId, required this.item, required this.suppliers, required this.onSaved, this.edit});

  final int requestId;
  final BrideItem item;
  final List<Map<String, dynamic>> suppliers;
  final BrideOption? edit;
  final void Function(BrideRequest r) onSaved;

  @override
  State<_OptionSheet> createState() => _OptionSheetState();
}

class _OptionSheetState extends State<_OptionSheet> {
  late final _title = TextEditingController(text: widget.edit?.title ?? '');
  late final _price = TextEditingController(text: widget.edit == null ? '' : '${widget.edit!.price}');
  late final _cost = TextEditingController(text: '${widget.edit?.cost ?? ''}');
  late final _note = TextEditingController(text: widget.edit?.note ?? '');
  late final _supplier = TextEditingController(text: widget.edit?.supplier ?? '');
  late final _supplierPhone = TextEditingController(text: widget.edit?.supplierPhone ?? '');
  final _photos = <Uint8List>[];
  Future<List<Map<String, dynamic>>>? _library;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    for (final c in [_title, _price, _cost, _note, _supplier, _supplierPhone]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _camera() async {
    final x = await ImagePicker().pickImage(source: ImageSource.camera, maxWidth: 1400, imageQuality: 84);
    final bytes = await x?.readAsBytes();
    if (bytes != null && mounted && _photos.length < 5) setState(() => _photos.add(bytes));
  }

  Future<void> _gallery() async {
    final files = await ImagePicker().pickMultiImage(maxWidth: 1400, imageQuality: 84);
    final more = [for (final f in files.take(5 - _photos.length)) await f.readAsBytes()];
    if (mounted) setState(() => _photos.addAll(more));
  }

  Future<void> _run(Future<BrideRequest> Function(AdminRepository repo) call, {bool again = false}) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final r = await call(context.read<AdminRepository>());
      if (!mounted) return;
      if (!again) {
        Navigator.pop(context, r);
        return;
      }
      widget.onSaved(r);
      setState(() {
        _busy = false;
        _photos.clear();
        for (final c in [_title, _price, _cost, _note]) {
          c.clear();
        }
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = errorText(e);
      });
    }
  }

  void _save({bool again = false}) {
    final price = int.tryParse(cleanPhone(_price.text)) ?? 0;
    if (_title.text.trim().isEmpty || price < 1) {
      setState(() => _error = 'اكتب الاسم والسعر');
      return;
    }
    final cost = cleanPhone(_cost.text);
    final edit = widget.edit;
    if (edit != null) {
      _run((repo) => repo.brideCall('PATCH', widget.requestId, path: '/options/${edit.id}', body: {'title': _title.text.trim(), 'price': price, if (cost.isNotEmpty) 'cost': int.parse(cost), 'note': _note.text.trim(), 'supplier': _supplier.text.trim(), 'supplier_phone': cleanPhone(_supplierPhone.text)}));
      return;
    }
    _run(
      (repo) => repo.addBrideOption(
          widget.requestId,
          widget.item.id,
          {
            'title': _title.text.trim(),
            'price': '$price',
            if (cost.isNotEmpty) 'cost': cost,
            if (_note.text.trim().isNotEmpty) 'note': _note.text.trim(),
            if (_supplier.text.trim().isNotEmpty) 'supplier': _supplier.text.trim(),
            if (_supplierPhone.text.trim().isNotEmpty) 'supplier_phone': cleanPhone(_supplierPhone.text),
          },
          _photos),
      again: again,
    );
  }

  @override
  Widget build(BuildContext context) {
    final editing = widget.edit != null;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 16, 20, 16 + MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(editing ? 'تعديل الاختيار' : 'اختيار لـ ${widget.item.name} × ${widget.item.qty}', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: kNavy)),
            const SizedBox(height: 12),
            if (!editing) ...[
              Row(
                children: [
                  Expanded(child: FilledButton.icon(style: FilledButton.styleFrom(minimumSize: const Size(0, 48)), onPressed: _busy || _photos.length >= 5 ? null : _camera, icon: const Icon(Icons.photo_camera_outlined), label: const Text('صوّر'))),
                  const SizedBox(width: 8),
                  Expanded(child: OutlinedButton.icon(style: OutlinedButton.styleFrom(minimumSize: const Size(0, 48)), onPressed: _busy || _photos.length >= 5 ? null : _gallery, icon: const Icon(Icons.photo_library_outlined), label: const Text('من المعرض'))),
                ],
              ),
              if (_photos.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 10),
                  child: Wrap(
                    spacing: 8,
                    children: [
                      for (var i = 0; i < _photos.length; i++)
                        InputChip(
                          label: Text('صورة ${i + 1}'),
                          avatar: CircleAvatar(backgroundImage: MemoryImage(_photos[i])),
                          onDeleted: () => setState(() => _photos.removeAt(i)),
                        ),
                    ],
                  ),
                ),
              const SizedBox(height: 10),
            ],
            TextField(controller: _title, maxLength: 100, decoration: const InputDecoration(labelText: 'الاسم اللي هتشوفه', counterText: '')),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(child: TextField(controller: _price, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'سعر القطعة ليها'))),
                const SizedBox(width: 10),
                Expanded(child: TextField(controller: _cost, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'تكلفتها علينا'))),
              ],
            ),
            const SizedBox(height: 10),
            TextField(controller: _note, maxLength: 500, decoration: const InputDecoration(labelText: 'وصف ليها (اختياري)', hintText: 'الخامة، الألوان، المقاسات', counterText: '')),
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(14)),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('ليك إنت بس، مش بيظهر ليها', style: TextStyle(color: kMuted, fontSize: 12.5, fontWeight: FontWeight.w700)),
                  const SizedBox(height: 8),
                  TextField(controller: _supplier, maxLength: 80, decoration: const InputDecoration(labelText: 'هنجيبه منين', counterText: '')),
                  if (widget.suppliers.isNotEmpty)
                    Wrap(
                      spacing: 6,
                      children: [
                        for (final s in widget.suppliers.take(6))
                          ActionChip(
                            label: Text('${s['name']}'),
                            onPressed: () => setState(() {
                              _supplier.text = '${s['name']}';
                              _supplierPhone.text = '${s['phone'] ?? ''}';
                            }),
                          ),
                      ],
                    ),
                  const SizedBox(height: 8),
                  TextField(controller: _supplierPhone, keyboardType: TextInputType.phone, textDirection: TextDirection.ltr, decoration: const InputDecoration(labelText: 'رقمه')),
                ],
              ),
            ),
            if (_error != null) Padding(padding: const EdgeInsets.only(top: 10), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w600))),
            const SizedBox(height: 14),
            FilledButton(onPressed: _busy ? null : _save, child: _busy ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : Text(editing ? 'حفظ' : 'ضيف')),
            if (!editing) ...[
              TextButton(onPressed: _busy ? null : () => _save(again: true), child: const Text('ضيف واكتب غيره')),
              if (_library == null)
                TextButton.icon(onPressed: () => setState(() {
                          _library = context.read<AdminRepository>().brideLibrary('');
                        }), icon: const Icon(Icons.history), label: const Text('استخدم اختيار من قبل كده'))
              else
                FutureBuilder<List<Map<String, dynamic>>>(
                  future: _library,
                  builder: (context, snap) {
                    if (snap.connectionState != ConnectionState.done) return const Padding(padding: EdgeInsets.all(16), child: Center(child: CircularProgressIndicator()));
                    final list = snap.data ?? const <Map<String, dynamic>>[];
                    if (list.isEmpty) return const Text('لسه مفيش اختيارات محفوظة.', textAlign: TextAlign.center, style: TextStyle(color: kMuted));
                    return Column(
                      children: [
                        for (final o in list.take(20))
                          ListTile(
                            contentPadding: EdgeInsets.zero,
                            leading: ClipRRect(borderRadius: BorderRadius.circular(8), child: SizedBox(width: 44, height: 54, child: NetImage(url: '${o['image'] ?? ''}'.isEmpty ? '' : _photo('${o['image']}')))),
                            title: Text('${o['title']}', maxLines: 1, overflow: TextOverflow.ellipsis),
                            subtitle: Text('${o['price']} ج.م · ${o['supplier'] ?? 'من غير مورّد'}'),
                            trailing: const Icon(Icons.add_circle_outline, color: kOrange),
                            onTap: _busy ? null : () => _run((repo) => repo.addBrideOption(widget.requestId, widget.item.id, {'copy_from': '${o['id']}'}, const [])),
                          ),
                      ],
                    );
                  },
                ),
            ],
          ],
        ),
      ),
    );
  }
}
